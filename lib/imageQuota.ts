// =========================================
// Daily quota for the public image generator.
//
// Anonymous visitors get IMAGE_DAILY_LIMIT images per LOCAL calendar day.
// The browser sends its UTC offset (minutes east of UTC) so "today" rolls over
// at the visitor's own midnight instead of UTC's — someone in UTC+5 gets a
// fresh 2 images at 00:00 their time, not 5 hours later.
//
// Two counters are checked per request:
//   1. the visitor's anonymous client token — the real, user-facing budget;
//   2. a coarse per-IP ceiling — the token lives in localStorage and is
//      therefore trivial to rotate, so without this second limit a single
//      origin could mint unlimited fresh 2-image budgets.
//
// State lives in Redis so the budget holds across every app instance and
// survives a redeploy. Without Redis we degrade to a per-process Map, which is
// still correct for a single instance.
//
// Identifiers are hashed before they become Redis keys: the raw client token
// never leaves this process and key length stays bounded regardless of what a
// caller puts in the header.
// =========================================

import { createHash } from "crypto";
import { getRedis } from "@/lib/redisRateLimiter";

/** Images a single visitor may generate per local day. */
export const IMAGE_DAILY_LIMIT = 2;

/**
 * Per-IP ceiling, deliberately well above IMAGE_DAILY_LIMIT. It exists only
 * to bound the damage from token rotation and shared NATs, not to gate normal
 * use — a household behind one router still gets its own 2 per person.
 */
export const IMAGE_IP_DAILY_LIMIT = 10;

const DAY_MS = 86_400_000;

// Claim + refund run as Lua so concurrent requests can't both read "1 used",
// both decide to proceed, and overshoot the limit.
const CLAIM_LUA = `
local limit = tonumber(ARGV[1])
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if cur >= limit then
  return {0, cur}
end
local n = redis.call('INCR', KEYS[1])
redis.call('EXPIREAT', KEYS[1], ARGV[2])
return {1, n}
`;

const REFUND_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if cur <= 0 then
  return 0
end
return redis.call('DECR', KEYS[1])
`;

export type QuotaState = {
  allowed: boolean;
  used: number;
  remaining: number;
  limit: number;
  /** Epoch ms of the visitor's next local midnight. */
  resetAt: number;
};

// --- in-memory fallback (single instance / no REDIS_URL) ---
const memory = new Map<string, { day: number; count: number }>();
const MEMORY_MAX_KEYS = 5000;

function sweepMemory(): void {
  if (memory.size < MEMORY_MAX_KEYS) return;
  const now = Date.now();
  for (const [key, entry] of memory) {
    if (now >= entry.day + DAY_MS) memory.delete(key);
  }
  // Still oversized after dropping expired days: clear outright rather than
  // let a single process grow without bound. Worst case a few visitors get an
  // extra generation until the next claim.
  if (memory.size >= MEMORY_MAX_KEYS) memory.clear();
}

// UTC-14:00 .. UTC+14:00. Anything outside that (or non-numeric) is treated as
// UTC so a hostile header can't push the day boundary somewhere absurd.
function clampTzOffset(minutes: unknown): number {
  const n = Number(minutes);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-840, Math.min(840, Math.trunc(n)));
}

export function localDayIndex(now: number, tzOffsetMinutes: number): number {
  return Math.floor((now + clampTzOffset(tzOffsetMinutes) * 60_000) / DAY_MS);
}

export function nextLocalMidnight(now: number, tzOffsetMinutes: number): number {
  const tz = clampTzOffset(tzOffsetMinutes) * 60_000;
  return (localDayIndex(now, tzOffsetMinutes) + 1) * DAY_MS - tz;
}

function hashIdentifier(identifier: string): string {
  return createHash("sha256").update(identifier || "anonymous").digest("hex").slice(0, 32);
}

type Bucket = { redisKey: string; memKey: string; day: number; resetAt: number };

function bucketFor(scope: string, identifier: string, now: number, tzOffsetMinutes: number): Bucket {
  const hash = hashIdentifier(identifier);
  const day = localDayIndex(now, tzOffsetMinutes);
  return {
    redisKey: `imgquota:${scope}:${day}:${hash}`,
    memKey: `${scope}:${hash}`,
    day,
    resetAt: nextLocalMidnight(now, tzOffsetMinutes),
  };
}

function stateFrom(allowed: boolean, count: number, limit: number, resetAt: number): QuotaState {
  const used = Math.max(0, count);
  return {
    allowed,
    used,
    remaining: Math.max(0, limit - used),
    limit,
    resetAt,
  };
}

function memoryCount(bucket: Bucket): number {
  const entry = memory.get(bucket.memKey);
  if (!entry || entry.day !== bucket.day) return 0;
  return entry.count;
}

/** Read the current count without spending anything. */
export async function readDailyQuota(opts: {
  scope: string;
  identifier: string;
  limit: number;
  tzOffsetMinutes: number;
  now?: number;
}): Promise<QuotaState> {
  const now = opts.now ?? Date.now();
  const bucket = bucketFor(opts.scope, opts.identifier, now, opts.tzOffsetMinutes);
  const r = getRedis();

  if (r) {
    try {
      const raw = await r.get(bucket.redisKey);
      const n = raw ? Number(raw) : 0;
      const count = Number.isFinite(n) && n > 0 ? n : 0;
      return stateFrom(count < opts.limit, count, opts.limit, bucket.resetAt);
    } catch (err) {
      console.warn("⚠️ image quota read failed, falling back to memory:", err);
    }
  }

  const count = memoryCount(bucket);
  return stateFrom(count < opts.limit, count, opts.limit, bucket.resetAt);
}

/**
 * Atomically spend one unit of the budget. Returns `allowed: false` (and does
 * not increment) once the limit is reached.
 */
export async function claimDailyQuota(opts: {
  scope: string;
  identifier: string;
  limit: number;
  tzOffsetMinutes: number;
  now?: number;
}): Promise<QuotaState> {
  const now = opts.now ?? Date.now();
  const bucket = bucketFor(opts.scope, opts.identifier, now, opts.tzOffsetMinutes);
  const r = getRedis();

  if (r) {
    try {
      const result = (await r.eval(
        CLAIM_LUA,
        1,
        bucket.redisKey,
        String(opts.limit),
        String(Math.floor(bucket.resetAt / 1000) + 60)
      )) as [number, number] | null;

      if (result) {
        const allowed = Number(result[0]) === 1;
        const count = Number(result[1]) || 0;
        return stateFrom(allowed, count, opts.limit, bucket.resetAt);
      }
    } catch (err) {
      console.warn("⚠️ image quota claim failed, falling back to memory:", err);
    }
  }

  sweepMemory();
  const count = memoryCount(bucket);
  if (count >= opts.limit) {
    return stateFrom(false, count, opts.limit, bucket.resetAt);
  }
  const next = count + 1;
  memory.set(bucket.memKey, { day: bucket.day, count: next });
  return stateFrom(true, next, opts.limit, bucket.resetAt);
}

/**
 * Give a claimed unit back. Used when the provider call fails, so a server
 * error or a timeout doesn't silently cost the visitor one of only 2 images.
 */
export async function refundDailyQuota(opts: {
  scope: string;
  identifier: string;
  tzOffsetMinutes: number;
  now?: number;
}): Promise<void> {
  const now = opts.now ?? Date.now();
  const bucket = bucketFor(opts.scope, opts.identifier, now, opts.tzOffsetMinutes);
  const r = getRedis();

  if (r) {
    try {
      await r.eval(REFUND_LUA, 1, bucket.redisKey);
      return;
    } catch (err) {
      console.warn("⚠️ image quota refund failed, falling back to memory:", err);
    }
  }

  const count = memoryCount(bucket);
  if (count > 0) memory.set(bucket.memKey, { day: bucket.day, count: count - 1 });
}
