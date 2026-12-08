"use client";

import { buildCitations, type CitableSource } from "@/lib/citationLine";
import { useT } from "@/lib/i18n";

/**
 * The trailing source line under a reply that cited its references:
 *
 *     Sources: Britannica [1]; World Atlas [2]; Wikipedia [9].
 *
 * The Websites panel already lists every reference as a card, but it is behind
 * a button, so a reader checking where a fact came from had to go looking for
 * it. This puts the attribution directly under the claim, which is the whole
 * point of the model's inline `[n]` markers — they are otherwise dangles.
 *
 * Renders nothing when there is nothing to attribute, so an unsourced reply
 * does not grow an empty heading.
 */
export default function CitationLine({
  content,
  sources,
}: {
  content: string;
  sources: CitableSource[];
}) {
  const t = useT();
  if (!sources || sources.length === 0) return null;

  const citations = buildCitations(content, sources);
  if (citations.length === 0) return null;

  return (
    <div
      className="dc-citations mt-3 border-t border-[#333333] pt-2.5 text-[12px] leading-relaxed text-[#9a9a9a]"
      data-selectable-msg=""
    >
      <span className="font-medium text-[#7a7a7a]">{t("sources.heading")}:&nbsp;</span>
      {citations.map((c, i) => (
        <span key={`${c.n}-${c.url}`}>
          {i > 0 ? ";\u00a0" : null}
          <a
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            title={c.url}
            className="text-[#9a9a9a] underline decoration-[#333333] underline-offset-2 transition hover:text-[#ffffff] dc-l-a hover:decoration-[#e5e5e5] dc-l-dec"
          >
            {c.label}
          </a>
          <span className="whitespace-nowrap"> [{c.n}]</span>
        </span>
      ))}
      .
    </div>
  );
}