"use client";

import { useEffect, useState } from "react";
import { X, ExternalLink } from "lucide-react";
import { getSportsMatch, type SportsMatch } from "@/lib/sports";
import { useT } from "@/lib/i18n";

// Auto-refresh for live matches: re-fetch via /api/sports (server-side cached
// 60s by SportScore) so a live score stays current while the user watches.
const LIVE_REFRESH_MS = 60_000;

function Logo({ src, alt }: { src?: string | null; alt: string }) {
  if (!src) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#242424] text-[11px] font-semibold text-[#9a9a9a]">
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote provider logos
    <img src={src} alt={alt} className="h-9 w-9 shrink-0 rounded-full object-contain" loading="lazy" />
  );
}

function formatKickoff(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString([], {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

type SportsScoreCardProps = {
  query: string;
  match: SportsMatch;
  onDismiss: () => void;
};

export default function SportsScoreCard({ query, match, onDismiss }: SportsScoreCardProps) {
  const t = useT();
  const [current, setCurrent] = useState<SportsMatch>(match);
  // The parent renders this card with key={match.url + query}, so switching to
  // a different match remounts it with a fresh initial state.

  // Poll while the match is live so the score stays fresh.
  useEffect(() => {
    if (current.status !== "live") return;
    const t = setInterval(async () => {
      const fresh = await getSportsMatch(query);
      if (fresh) {
        setCurrent(fresh);
      }
    }, LIVE_REFRESH_MS);
    return () => clearInterval(t);
  }, [current.status, query]);

  const m = current;
  const isLive = m.status === "live";
  const isUpcoming = m.status === "upcoming";
  const scoreText =
    isUpcoming
      ? t("sports.vs")
      : `${m.homeScore ?? "-"} - ${m.awayScore ?? "-"}`;

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#333333] bg-[#121212]">
      <div className="flex items-center gap-2 border-b border-[#242424] px-4 py-2.5">
        {m.competitionLogo ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote provider logo
          <img src={m.competitionLogo} alt="" className="h-4 w-4 object-contain" loading="lazy" />
        ) : (
          <span className="h-4 w-4 rounded-sm bg-[#242424]" />
        )}
        <span className="truncate text-xs font-medium text-[#9a9a9a]">
          {m.competition || m.sport}
        </span>
        <span className="ml-auto text-[11px] text-[#7a7a7a]">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#f5f5f5]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#3a3a3a]" />
              {t("sports.live")}
              {current.liveMinute ? ` ${current.liveMinute}` : ""}
            </span>
          ) : (
            formatKickoff(m.time)
          )}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("sports.dismiss")}
          className="ml-1 flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] transition-colors hover:bg-[#242424] hover:text-[#d4d4d4]"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex items-center justify-center gap-4 px-4 py-4 sm:gap-8">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-semibold text-[#f5f5f5]">{m.home}</p>
            <p className="text-[11px] text-[#7a7a7a]">{t("sports.home")}</p>
          </div>
          <Logo src={m.homeLogo} alt={m.home} />
        </div>

        <div className="flex shrink-0 flex-col items-center px-1">
          <span
            className={`text-2xl font-bold tabular-nums ${
              isLive ? "text-[#f5f5f5]" : "text-[#f5f5f5]"
            }`}
          >
            {scoreText}
          </span>
          <span className="mt-0.5 text-[11px] text-[#7a7a7a]">
            {m.statusText || (isLive ? t("sports.inProgress") : "")}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Logo src={m.awayLogo} alt={m.away} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#f5f5f5]">{m.away}</p>
            <p className="text-[11px] text-[#7a7a7a]">{t("sports.away")}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 border-t border-[#242424] px-4 py-2 text-[11px] text-[#7a7a7a]">
        <a
          href={m.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-[#e5e5e5] dc-l-a"
        >
          <ExternalLink size={11} />
          {t("sports.matchCenter")}
        </a>
        <span className="mx-1 text-[#333333]">•</span>
        <span>
          {t("sports.poweredBy")}{" "}
          <a
            href="https://sportscore.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#e5e5e5] dc-l-a"
          >
            SportScore
          </a>
        </span>
      </div>
    </div>
  );
}