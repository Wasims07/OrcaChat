"use client";

import { ExternalLink, Globe, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import SiteIcon from "@/components/UI/SiteIcon";

// Favicons come from arbitrary external URLs and need an onError fallback,
// which next/image doesn't support — keep the native <img> here.
/* eslint-disable @next/next/no-img-element */

export type Source = {
  title: string;
  url: string;
  domain?: string;
  /**
   * The real publisher, when `url` is an aggregator redirect (news.google.com).
   * Displayed in place of the redirect's host so a news source reads
   * "Ars Technica" rather than "news.google.com".
   */
  publisherName?: string;
  publisherDomain?: string;
  isAggregatorLink?: boolean;
  favicon?: string;
  snippet?: string;
  /** `false` = full page text was read; `true` = only the engine snippet. */
  snippetOnly?: boolean;
};

type SourcesProps = {
  sources: Source[];
  citedUrls?: string[];
  className?: string;
};

export default function Sources({ sources, citedUrls, className = "" }: SourcesProps) {
  const t = useT();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!sources || sources.length === 0) {
    return null;
  }

  // Extract domain from URL if not provided
  const getDomain = (url: string) => {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace("www.", "");
    } catch {
      return url;
    }
  };

  /**
   * Favicon URL, resolved against the DISPLAY domain rather than the link.
   *
   * This is the whole point of the publisher fields: a news ref's href is a
   * news.google.com redirect, so keying the favicon off `url` gave every source
   * Google's own icon. Keying off the publisher gives the real outlet's icon.
   */
  const getFavicon = (domain: string, url: string) => {
    const host = domain || getDomain(url);
    if (!host) return null;
    return `/api/favicon?domain=${host}`;
  };

  return (
    <div className={`mt-4 w-full ${className}`}>
      {/* Header with count */}
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#3a3a3a]/10 dc-l-at border border-[#d4d4d4]/20 dc-l-ad-soft">
          <Globe size={12} className="text-[#e5e5e5] dc-l-a" />
        </div>
        <span className="text-xs font-medium text-[#9a9a9a] tracking-wide uppercase">
          {t("sources.heading")}
        </span>
        <span className="text-[10px] text-[#9a9a9a] bg-[#242424] px-2 py-0.5 rounded-full">
          {citedUrls && citedUrls.length > 0 ? `${citedUrls.length} cited · ${sources.length - citedUrls.length} also searched` : sources.length}
        </span>
      </div>

      {/* Cited */}
      {citedUrls && citedUrls.length > 0 && (
        <div className="mb-2 text-[11px] text-[#9a9a9a]">Cited</div>
      )}
      <div className="flex flex-wrap gap-2">
        {(citedUrls && citedUrls.length > 0 ? sources.filter((s) => citedUrls.includes(s.url)) : sources).map((source, index) => {
          // Publisher first: an aggregator's host is never what we want to show.
          const domain =
            source.publisherDomain || source.domain || getDomain(source.url);
          const favicon = source.favicon || getFavicon(domain, source.url);
          const isHovered = hoveredIndex === index;

          return (
            <a
              key={`${source.url}-${index}`}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className={`
                dc-source-card
                group relative flex max-w-[280px] items-center gap-3 rounded-md
                border border-[#333333] bg-[#121212] px-3 py-2.5
                transition-all duration-200
                hover:border-[#d4d4d4] dc-l-adh hover:bg-[#1a1a1a]
                ${isHovered ? 'border-[#d4d4d4] dc-l-ad bg-[#1a1a1a]' : ''}
              `}
            >
              {/* Favicon / Icon */}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#242424] border border-[#333333] overflow-hidden">
                <SiteIcon domain={source.domain || getDomain(source.url)} size={16} />
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[#d4d4d4] group-hover:text-[#f5f5f5] transition">
                  {source.title || domain}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="truncate text-[10px] text-[#9a9a9a]">
                    {domain}
                  </span>
                  {typeof source.snippetOnly === "boolean" && (
                    <span
                      className={`shrink-0 rounded-full border px-1.5 py-px text-[9px] leading-tight ${
                        source.snippetOnly
                          ? "border-[var(--border)] text-[var(--muted)]"
                          : "border-[var(--accent-soft)] text-[var(--accent)]"
                      }`}
                      title={source.snippetOnly ? "Only the search snippet was available" : "Page text was read in full"}
                    >
                      {source.snippetOnly ? "Snippet only" : "Read in full"}
                    </span>
                  )}
                  {isHovered && (
                    <CheckCircle2 size={10} className="text-[#e5e5e5] dc-l-a shrink-0" />
                  )}
                </div>
              </div>

              {/* External Link Icon */}
              <ExternalLink
                size={13}
                className={`
                  shrink-0 transition-all duration-200
                  ${isHovered ? 'text-[#e5e5e5] dc-l-a translate-x-0.5' : 'text-[#9a9a9a]'}
                `}
              />
            </a>
          );
        })}
      </div>
    </div>
  );
}