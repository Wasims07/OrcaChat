// "What day does the user actually want news from?"
//
// THE BUG THIS FIXES
// A query like "latest news" was mapped to Google News' `when:7d`, so a
// "current news" search happily returned four-day-old stories. Worse, every
// provider's own filter is approximate in a different way: Brave's `pd` and
// Google's `when:1d` both mean "the last 24 HOURS", not "today". For anyone
// asking at 9am, or anywhere far from UTC, a rolling 24-hour window is the
// wrong set — it leaks yesterday evening and can miss this morning.
//
// THE FIX
// Two layers, because neither alone is sufficient:
//   1. Ask each provider for the NARROWEST window that can work, so we are not
//      shipping 100 results and throwing away 95 of them.
//   2. Then filter the survivors on their actual publish date, in the user's own
//      timezone. This is the exact step no provider filter does for us, and it
//      is what makes "today" mean today rather than "the last 24 hours".
//
// Pure and dependency-free so it can be unit-tested exhaustively and reused by
// both the browser prefetch and the server fetch.

export type NewsWindow = {
  /** Inclusive start, "YYYY-MM-DD" in the target timezone. */
  from: string;
  /** Inclusive end, "YYYY-MM-DD". */
  to: string;
  /** True when the window is exactly the user's current calendar day. */
  isToday: boolean;
  /** Human label for logs. */
  label: string;
};

const DAY_MS = 86_400_000;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/** `Intl` is the only correct way to resolve a timezone without a date library. */
function formatter(timeZone: string): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return null;
  }
}

/** Calendar day of an instant, as seen in `timeZone`, as "YYYY-MM-DD". */
export function calendarDayInTz(iso: string, timeZone: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const fmt = formatter(timeZone);
  if (!fmt) return new Date(ms).toISOString().slice(0, 10);
  // en-CA renders as YYYY-MM-DD, which is exactly the shape we want.
  const parts = fmt.format(new Date(ms));
  return /^\d{4}-\d{2}-\d{2}$/.test(parts) ? parts : null;
}

export function todayInTz(timeZone: string, now = Date.now()): string {
  return calendarDayInTz(new Date(now).toISOString(), timeZone) ?? new Date(now).toISOString().slice(0, 10);
}

/** Shift a "YYYY-MM-DD" day string by whole days, staying in that calendar. */
function shiftDay(day: string, delta: number): string {
  const ms = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(ms)) return day;
  return new Date(ms + delta * DAY_MS).toISOString().slice(0, 10);
}

function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
}

function window(from: string, to: string, label: string): NewsWindow {
  return { from, to, isToday: from === to && label === "today", label };
}

/**
 * Work out the day window the question is asking for.
 *
 * ORDER MATTERS. Explicit dates are resolved BEFORE recency words, because
 * "latest news from 2024-03-05" is a request for a specific day. Checking
 * "latest" first swallowed the date and answered with today — the exact
 * complaint this module was written to fix.
 *
 * Returns null when the question names no time at all — the caller then decides
 * its own default (today, for a bare "news" question).
 */
export function parseTargetDate(
  query: string | null | undefined,
  { timezone = "UTC", now = Date.now() }: { timezone?: string; now?: number } = {}
): NewsWindow | null {
  const q = (query || "").trim();
  if (!q) return null;
  const today = todayInTz(timezone, now);

  // ---- 1. Explicit, unambiguous dates. Checked first so they win over
  // "latest"/"current", which would otherwise mask them. ----

  // ISO: 2026-10-02
  const iso = q.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const day = `${iso[1]}-${iso[2]}-${iso[3]}`;
    if (isRealDay(day)) return window(day, day, day);
  }

  // Year-first with slashes/dots: 2026/03/05, 2026.03.05. Unambiguous, and a
  // common format, so it is handled before the ambiguous day/month case below —
  // otherwise "2026/03/05" fails the two-digit-first regex and silently degrades
  // to a whole-year window.
  const yearFirst = q.match(/\b(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})\b/);
  if (yearFirst) {
    const [, y, mo, d] = yearFirst;
    const day = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (isRealDay(day)) return window(day, day, day);
  }

  // Numeric with separators: 02/10/2026, 02.10.2026.
  // DD/MM and MM/DD are both plausible and indistinguishable from the text
  // alone. Day-first is tried first because it is the majority convention, so
  // "05/03/2026" reads as 5 March. The result string is always YYYY-MM-DD, which
  // means the day-first candidate puts `b` in the month slot: easy to invert.
  const numeric = q.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);
  if (numeric) {
    const [, a, b, year] = numeric;
    const candidates = [
      // a = day, b = month (day-first, preferred)
      `${year}-${b.padStart(2, "0")}-${a.padStart(2, "0")}`,
      // a = month, b = day (month-first, fallback)
      `${year}-${a.padStart(2, "0")}-${b.padStart(2, "0")}`,
    ];
    for (const day of candidates) {
      if (isRealDay(day)) return window(day, day, day);
    }
  }

  // Named month with a day number: "october 2", "2 october", "oct 2", "2nd oct".
  const named = q.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\.?,?\s*(\d{4})?\b|\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\b/i
  );
  if (named) {
    const monthName = (named[2] || named[4] || "").toLowerCase();
    const month = MONTHS[monthName];
    const dayNum = Number(named[1] || named[5]);
    const year = named[3] || named[6];
    if (month && dayNum >= 1 && dayNum <= 31) {
      // No year given: assume the current one, and if that lands in the future
      // it was last year ("news on march 3" said in October).
      let y = year ? Number(year) : Number(today.slice(0, 4));
      let day = `${y}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      if (!year && day > today) {
        y -= 1;
        day = `${y}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      }
      if (isRealDay(day)) return window(day, day, day);
    }
  }

  // ---- 2. Relative days and recency wording. ----

  if (
    /\btoday\b|\btonight\b|\bthis morning\b|\bright now\b|\bjust now\b|\bcurrently\b|\blatest\b|\bbreaking\b|\bcurrent\b|\bnow\b/i.test(
      q
    )
  ) {
    return window(today, today, "today");
  }
  if (/\byesterday\b/i.test(q)) {
    const d = shiftDay(today, -1);
    return window(d, d, "yesterday");
  }
  // An explicit multi-day range is a deliberate request, not an accident.
  if (/\bthis week\b|\blast week\b|\bpast week\b|\bthis month\b|\blast month\b/i.test(q)) {
    const days = /\bthis month\b|\blast month\b/i.test(q) ? 30 : 7;
    return window(shiftDay(today, -(days - 1)), today, `${days}d`);
  }
  if (/\blast (?:hour|24 hours?)\b|\bpast (?:hour|24 hours?)\b|\blast 2 hours?\b/i.test(q)) {
    return window(today, today, "today");
  }

  // ---- 3. A bare year: that year's coverage, not today's. ----
  // Also the fallback for a date-shaped token that could not be parsed, e.g.
  // "2026-02-31" — a whole year is a better guess than today's news.
  const bareYear = q.match(/\b(19|20)\d{2}\b/);
  if (bareYear) {
    const y = bareYear[0];
    return window(`${y}-01-01`, `${y}-12-31`, y);
  }

  return null;
}

/**
 * The default for a news question that names no time: today only.
 *
 * This is the behaviour change. It used to be "the last 7 days", which is why a
 * search for current news surfaced four-day-old stories.
 */
export function defaultNewsWindow(timezone: string, now = Date.now()): NewsWindow {
  const today = todayInTz(timezone, now);
  return window(today, today, "today");
}

/** Does a publish date fall inside the window, in the target timezone? */
export function isWithinWindow(
  publishedAt: string | null | undefined,
  w: NewsWindow | null,
  timezone: string
): boolean {
  if (!w) return true;
  // An undated article cannot be shown to satisfy a date request: claiming it is
  // today's news without knowing when it was published is the exact failure this
  // whole feature exists to prevent.
  if (!publishedAt) return false;
  const day = calendarDayInTz(publishedAt, timezone);
  if (!day) return false;
  return day >= w.from && day <= w.to;
}

/** Drop everything outside the window. */
export function filterByWindow<T extends { publishedAt?: string }>(
  refs: T[],
  w: NewsWindow | null,
  timezone: string
): T[] {
  if (!w) return refs;
  return refs.filter((r) => isWithinWindow(r.publishedAt, w, timezone));
}

// =========================================
// Provider-specific vocabulary
// =========================================

/**
 * Brave `freshness` accepts `pd`/`pw`/`pm`/`py` OR a custom `YYYY-MM-DDtoYYYY-MM-DD`
 * range, so an absolute window can be pushed down rather than filtered locally.
 */
export function braveFreshness(w: NewsWindow): string {
  if (w.from === w.to) return `${w.from}to${w.to}`;
  return `${w.from}to${w.to}`;
}

/**
 * Google News' `when:` only understands relative windows (1h, 1d, 7d, 1y) and
 * has no absolute-date form, so anything other than a small relative window has
 * to be filtered client-side.
 */
export function googleWhen(w: NewsWindow, today: string): string | null {
  if (w.isToday) return "1d";
  if (w.from === w.to && w.to === shiftDay(today, -1)) return "2d";
  if (w.from === w.to && w.to === shiftDay(today, -2)) return "3d";
  // A named past day or an explicit year: ask for the widest window and let the
  // date filter do the work. "1y" is the ceiling.
  return "1y";
}

/**
 * GDELT takes precise absolute bounds as `startdatetime`/`enddatetime` in
 * `YYYYMMDDHHMMSS`, so it can honour a named past day natively.
 */
export function gdeltDateParams(
  w: NewsWindow
): { startdatetime?: string; enddatetime?: string } {
  const start = `${w.from.replace(/-/g, "")}000000`;
  const end = `${w.to.replace(/-/g, "")}235959`;
  return { startdatetime: start, enddatetime: end };
}
