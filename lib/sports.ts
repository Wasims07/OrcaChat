// =========================================
// Sports live-score card — client-side types + helpers.
//
// The chat UI detects queries that could be about sports fixtures and asks
// the server (/api/sports) for a matching live/upcoming/recent match. Server
// responses use this shape so the card renders identically for every sport.
// Data source: SportScore (free tier — requires a visible "Powered by
// SportScore" attribution on any page that renders the data).
// =========================================

export type SportsStatus = "live" | "upcoming" | "finished";

export type SportsMatch = {
  sport: string;
  home: string;
  away: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  homeScore: string | null;
  awayScore: string | null;
  status: SportsStatus;
  statusText: string | null;
  /** Live minute, e.g. "67'" — null when not in play. */
  liveMinute: string | null;
  /** ISO kickoff time. */
  time: string;
  competition: string | null;
  competitionLogo?: string | null;
  /** Link to the match page on the data provider. */
  url: string;
};

// Cheap client-side gate so random messages don't ping the sports endpoint.
// "A vs B" or a sports keyword is enough to attempt a lookup — the server
// returns "not found" quickly (and cached) when there's no real match.
export function looksLikeSportsQuery(q: string): boolean {
  const s = q.toLowerCase();
  if (/\bvs\b|\bv\.s\b/i.test(s)) return true;
  return /\b(football|soccer|premier league|la ?liga|champions league|serie a|bundesliga|ligue ?1|copa del rey|world cup|europa league|basketball|nba|wnba|euroleague|cricket|ipl|tennis|atp|wta|wimbledon|us open|match|score|fixtures|standings|line[- ]?up)\b/i.test(s);
}

export async function getSportsMatch(query: string): Promise<SportsMatch | null> {
  try {
    const res = await fetch(`/api/sports?q=${encodeURIComponent(query)}`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const data: { found?: boolean; match?: SportsMatch } = await res.json();
    return data?.found && data.match ? data.match : null;
  } catch {
    return null;
  }
}