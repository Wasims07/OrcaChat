// =========================================
// SSRF guard for server-side fetches of user-supplied URLs.
//
// The link-preview route fetches whatever URL appears in a chat message. That
// makes the server a proxy into whatever network it is deployed in: without a
// guard, a pasted `http://127.0.0.1:6379/` or `http://169.254.169.254/` reads
// loopback services and cloud instance metadata.
//
// `isBlockedProviderUrl` in lib/security.ts deliberately ALLOWS private ranges
// so self-hosted Ollama / LM Studio providers keep working. That is the wrong
// trade-off here — a link preview has no reason to reach private space — so this
// module is deliberately stricter.
//
// Limitation: the address is resolved before the request, so a hostile DNS
// server can still return a public address on the first lookup and a private one
// to the resolver `fetch` uses afterwards (DNS rebinding). Closing that fully
// requires pinning the connection to the vetted address, which `fetch` does not
// expose portably. This raises the cost of an attack; it does not make it
// impossible.
// =========================================

import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_V4_SUBNETS: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // RFC1918 private
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata
  ["172.16.0.0", 12], // RFC1918 private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.168.0.0", 16], // RFC1918 private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, incl. 255.255.255.255
];

function v4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

export function isPrivateAddress(ip: string): boolean {
  const address = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");

  if (net.isIPv4(address)) {
    const value = v4ToInt(address);
    if (value === null) return true; // malformed → refuse
    for (const [base, bits] of BLOCKED_V4_SUBNETS) {
      const baseValue = v4ToInt(base)!;
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      if ((value & mask) >>> 0 === (baseValue & mask) >>> 0) return true;
    }
    return false;
  }

  if (!net.isIPv6(address)) return true; // not an IP literal → refuse

  // IPv4-mapped / -compatible forms tunnel straight back into v4 space
  // (e.g. ::ffff:127.0.0.1), so unwrap before deciding.
  const mapped = /^::(?:ffff:)?(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(address);
  if (mapped) return isPrivateAddress(mapped[1]);

  if (address === "::" || address === "::1") return true; // unspecified, loopback
  if (address.startsWith("fe8") || address.startsWith("fe9") || address.startsWith("fea") || address.startsWith("feb")) {
    return true; // fe80::/10 link-local
  }
  if (address.startsWith("fc") || address.startsWith("fd")) return true; // fc00::/7 unique-local
  if (address.startsWith("ff")) return true; // ff00::/8 multicast
  // 2001:db8::/32 documentation, 2002::/16 6to4 wrapping v4
  if (address.startsWith("2001:db8")) return true;
  if (address.startsWith("2002:")) return true;

  return false;
}

export class BlockedTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlockedTargetError";
  }
}

/**
 * Resolve `hostname` and reject the URL unless every address it maps to is a
 * public unicast address. Literal IPs skip DNS and are checked directly.
 */
export async function assertPublicTarget(url: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BlockedTargetError("Invalid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BlockedTargetError("Unsupported protocol");
  }
  // Credentials in the URL can smuggle a key past a host check.
  if (parsed.username || parsed.password) {
    throw new BlockedTargetError("Credentials in URL are not allowed");
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new BlockedTargetError("Non-public address");
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new BlockedTargetError("Host could not be resolved");
  }

  if (records.length === 0) throw new BlockedTargetError("Host could not be resolved");
  // A hostname resolving to both public and private addresses is a rebinding
  // attempt; refuse rather than pick the convenient one.
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new BlockedTargetError("Host resolves to a non-public address");
    }
  }

  return parsed;
}