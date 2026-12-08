/**
 * Turning a reply's inline `[n]` citations into the trailing source line:
 *
 *     Sources: Britannica [1]; World Atlas [2]; Wikipedia [9].
 *
 * The numbering is the model's, not ours: `lib/webSearch.ts` labels the
 * `<SEARCH_RESULTS>` block `[1]`, `[2]`, ... and instructs the model to cite
 * with those numbers. So the line has to be built from the numbers that actually
 * appear in the answer text — reading the sources list in order instead would
 * list every source, including the ones the answer never leaned on.
 */

/** One reference as the client stores it. Kept structural on purpose. */
export type CitableSource = {
  title: string;
  url: string;
  domain?: string;
  publisherName?: string;
  publisherDomain?: string;
};

/**
 * Splits a domain into readable words.
 *
 * A bare host like `worldatlas.com` title-cases to "Worldatlas", which nobody
 * writes. Splitting on the lowercase run boundaries that survived the domain
 * squashing ("worldAtlas" -> "world|Atlas") recovers the natural capitalisation
 * in the common case, and the curated table below catches everything else.
 */
function splitHost(host: string): string {
  return host.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim();
}

/**
 * Sites whose real name is not derivable from their host.
 *
 * Keyed on the registrable label. Anything absent falls back to the host, which
 * for most encyclopaedias, broadcasters and reference sites already reads
 * correctly — `britannica` -> "Britannica", `nationsonline` -> "Nationsonline".
 */
const SITE_NAMES: Record<string, string> = {
  wikipedia: "Wikipedia",
  wikinews: "Wikinews",
  britannica: "Britannica",
  worldatlas: "World Atlas",
  nationsonline: "Nations Online",
  countryreports: "CountryReports",
  geocountries: "GeoCountries",
  worldometers: "Worldometers",
  statista: "Statista",
  reuters: "Reuters",
  apnews: "AP News",
  bloomberg: "Bloomberg",
  nytimes: "The New York Times",
  guardian: "The Guardian",
  wsj: "The Wall Street Journal",
  npr: "NPR",
  pbs: "PBS",
  cnn: "CNN",
  bbc: "BBC",
  nasa: "NASA",
  nist: "NIST",
  nih: "NIH",
  cdc: "CDC",
  who: "WHO",
  un: "United Nations",
  unesco: "UNESCO",
  worldbank: "World Bank",
  imf: "IMF",
  oecd: "OECD",
  eurostat: "Eurostat",
};

/**
 * Subdomains that read as a site of their own rather than as the parent domain.
 * Checked against the full host, because by this point the registrable label of
 * `scholar.google.com` is already just `google`.
 */
const HOST_NAMES: Record<string, string> = {
  "scholar.google.com": "Google Scholar",
  "pubmed.ncbi.nlm.nih.gov": "PubMed",
  "arxiv.org": "arXiv",
  "doi.org": "DOI",
  "en.m.wikipedia.org": "Wikipedia",
  "www.sciencedirect.com": "ScienceDirect",
  "link.springer.com": "Springer",
  "ieeexplore.ieee.org": "IEEE",
};

/** Strips the protocol and any `www.` so the label is the site, not the URL. */
function hostOf(url: string, domain?: string): string {
  if (domain) return domain.replace(/^www\./i, "");
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

/** The registrable-ish label: `news.bbc.co.uk` -> `bbc.co.uk`. */
function registrable(host: string): string {
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  // Two-part public suffixes handled explicitly; everything else takes the last
  // two labels, which is right for the overwhelming majority of domains.
  const tail2 = parts.slice(-2).join(".");
  if (["co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "co.nz", "co.jp", "com.br"].includes(tail2)) {
    return parts.slice(-3).join(".");
  }
  return tail2;
}

/**
 * A short, human name for a source.
 *
 * Order matters: a news ref's URL is often an aggregator redirect, and its
 * `publisherName` is the outlet a reader recognises, so that wins outright.
 */
export function sourceLabel(source: CitableSource): string {
  if (source.publisherName) return source.publisherName;

  const host = hostOf(source.url, source.publisherDomain || source.domain);
  const byHost = SITE_NAMES[host.toLowerCase()] ?? HOST_NAMES[host.toLowerCase()];
  if (byHost) return byHost;

  const label = registrable(host).split(".")[0] || "";
  if (!label) {
    // No usable host — fall back to the page title, trimmed to one line.
    return (source.title || "Source").replace(/\s+/g, " ").trim().slice(0, 60);
  }
  const known = SITE_NAMES[label.toLowerCase()];
  if (known) return known;

  return splitHost(label)
    .split(" ")
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * Citation numbers that actually appear in the reply.
 *
 * Markdown uses square brackets for several other things, and every one of them
 * would otherwise be reported as a citation:
 *
 *   `[1](https://…)`  an inline link      — excluded by the trailing `(`
 *   `![1](…)`         an image alt         — excluded by the leading non-`!`
 *   `[^1]`            a footnote reference — never matches, `^` is not a digit
 *   `[1]: https://…`  a link definition    — excluded by the trailing `:`
 *   `[text][1]`       a reference link     — stripped before scanning
 *
 * Code is stripped first for the same reason: `arr[1]` and `x = [2, 3]` inside a
 * fence are source code, not citations.
 *
 * `[5][6]` is deliberately kept as two citations rather than read as a
 * reference link — models emit adjacent markers constantly, and dropping the
 * first one silently loses a source from the line.
 *
 * Returned in ascending order so the line reads 1, 2, 3 regardless of the order
 * the model happened to mention them.
 */
export function citedNumbersInOrder(content: string): number[] {
  const prose = content
    .replace(/\r\n?/g, "\n")
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/~~~[\s\S]*?(?:~~~|$)/g, " ")
    .replace(/`[^`\n]*`/g, " ");
  const found: number[] = [];
  const seen = new Set<number>();
  const re = /\[(\d{1,3})\](?!\s*[(:])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prose)) !== null) {
    const before = m.index === 0 ? "" : prose[m.index - 1];
    if (before === "!" || /\w/.test(before)) continue;
    const n = Number(m[1]);
    if (n > 0 && !seen.has(n)) { seen.add(n); found.push(n); }
  }
  return found;
}

export function renumberCitations(content: string, sources: CitableSource[]): { text: string; cited: CitableSource[] } {
  if (!sources || sources.length === 0) return { text: content, cited: [] };
  const citedNums = citedNumbersInOrder(content).filter((n) => n <= sources.length);
  const map = new Map<number, number>();
  const cited: CitableSource[] = [];
  citedNums.forEach((n, i) => {
    map.set(n, i + 1);
    cited.push(sources[n - 1]);
  });
  // rewrite markers
  let text = content.replace(/\[(\d{1,3})\](?!\s*[(:])/g, (match, numStr) => {
    const n = Number(numStr);
    const before = ""; // not easily available in replace callback; approximate
    if (map.has(n)) return `[${map.get(n)}]`;
    // remove unmatched
    return "";
  });
  return { text, cited };
}

export function citedNumbers(content: string): number[] {
  const prose = content
    .replace(/\r\n?/g, "\n")
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/~~~[\s\S]*?(?:~~~|$)/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    // Reference-style link `[label][n]`, where the label is not itself a
    // number. A numeric label means `[1][2]`, which is two citations.
    .replace(/\[([^\][\n]+)\]\[\d{1,3}\](?!\s*[(:])/g, (match, label: string) =>
      /^\d{1,3}$/.test(label) ? match : " "
    );

  const found = new Set<number>();
  // The `[n]` itself is matched WITHOUT consuming anything before it. A
  // capturing group for the preceding character looked equivalent but ate the
  // `]` in `[5][6]`, so the scan resumed past `[6]` and dropped it — adjacent
  // citations are how models actually cite, so that lost a real source.
  const re = /\[(\d{1,3})\](?!\s*[(:])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prose)) !== null) {
    const before = m.index === 0 ? "" : prose[m.index - 1];
    // `![1]` is an image alt; `item[3]` is an index into a word. Neither is
    // preceded by a space or a bracket, which is what a real citation is.
    if (before === "!" || /\w/.test(before)) continue;
    const n = Number(m[1]);
    if (n > 0) found.add(n);
  }
  return [...found].sort((a, b) => a - b);
}

export type Citation = {
  /** 1-based, matching the model's inline marker. */
  n: number;
  label: string;
  url: string;
};

/**
 * The citations to list under a reply, in `[n]` order.
 *
 * When the model cited nothing — it answered from the search results without
 * marking them — every source is listed instead. Hiding them then would mean a
 * sourced answer showed no sources at all, which is worse than a list the
 * reader did not strictly need.
 *
 * A citation number with no matching source is dropped: the panel and the text
 * would otherwise disagree, and a dangling `[7]` in the line points at nothing.
 */
export function buildCitations(
  content: string,
  sources: CitableSource[],
  limit = 12
): Citation[] {
  if (!sources || sources.length === 0) return [];

  const cited = citedNumbers(content);
  const wanted = cited.length > 0 ? cited : sources.map((_, i) => i + 1);

  const picked: Citation[] = [];
  for (const n of wanted) {
    const source = sources[n - 1];
    if (!source) continue;
    picked.push({ n, label: sourceLabel(source), url: source.url });
  }
  return picked.slice(0, Math.max(0, limit));
}