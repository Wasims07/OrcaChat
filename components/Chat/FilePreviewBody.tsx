"use client";

import { memo, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AlertCircle, ExternalLink, File, Globe, Loader2 } from "lucide-react";
import { Source } from "@/components/Chat/WebSearch/Sources";
import { getAnonClientToken } from "@/lib/clientToken";
import { useT } from "@/lib/i18n";
import {
  classifyFile,
  FILE_META,
  formatFileSize,
  getDomain,
  getFavicon,
  parseCsv,
} from "@/lib/filePreview";

/** Its own component so the placeholder can reach the translator. */
function PdfPreviewLoading() {
  const t = useT();
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 size={24} className="animate-spin text-[#d4d4d4] dc-l-a" />
      <span className="ml-3 text-[#9a9a9a]">{t("common.loadingPreview")}</span>
    </div>
  );
}

const PdfPreview = dynamic(
  () => import("@/components/Chat/PdfPreview"),
  {
    ssr: false,
    loading: () => <PdfPreviewLoading />,
  }
);

// Favicon with graceful fallback to the Globe icon.
//
// `domain` is the DISPLAY domain, which for an aggregator-backed news ref is the
// real publisher rather than the redirect host. Keying the icon off `url` gave
// every news source Google's favicon, which is what made the panel look like it
// was only showing Google.
function SourceFavicon({ url, favicon, domain }: { url: string; favicon?: string; domain?: string }) {
  const [failed, setFailed] = useState(false);
  const src = favicon || getFavicon(`https://${domain || getDomain(url)}`);

  if (!src || failed) {
    return <Globe size={15} className="text-neutral-400" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={24}
      height={24}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-6 w-6 rounded-md"
    />
  );
}

/**
 * The content of the preview panel for uploaded files and web sources.
 * It deliberately renders *no* chrome (header, resize, footer) so the same
 * body can be hosted by the single shared preview shell.
 */
const FilePreviewBody = memo(function FilePreviewBody({
  file,
  sources,
  onObjectUrl,
}: {
  file: File | null;
  sources: Source[] | null;
  /** Lets the host shell render a working Download link for the same blob. */
  onObjectUrl?: (url: string | null) => void;
}) {
  const t = useT();
  const [docHtml, setDocHtml] = useState<string | null>(null);
  const [textContent, setTextContent] = useState("");
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Object URL for native viewers + download. Derived synchronously from the
  // file (created during render), with the previous URL revoked on change.
  const objectUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  // Revoke each object URL exactly once — when it is replaced or on unmount.
  // Cleanup only (no state set), so there is no cascading-render concern.
  useEffect(() => {
    const current = objectUrl;
    return () => {
      if (current) URL.revokeObjectURL(current);
    };
  }, [objectUrl]);

  // Hand the URL to the host shell so its footer Download link stays valid.
  // Clearing on the way out matters: the URL is revoked by the effect above, and
  // the shell must not be left holding a link to a blob that no longer exists.
  useEffect(() => {
    onObjectUrl?.(objectUrl);
    return () => onObjectUrl?.(null);
  }, [objectUrl, onObjectUrl]);

  // Read / convert content per file type. Resetting the preview state whenever
  // a new file is opened is an intentional reset-on-prop-change, so the
  // synchronous setState calls below are the correct pattern here.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!file) return;
    let cancelled = false;

    const kind = classifyFile(file);
    setError(null);
    setIsLoading(true);
    setDocHtml(null);
    setTextContent("");
    setCsvRows([]);
    setSheetNames([]);
    setActiveSheet("");

    const readAsBase64 = (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve((reader.result as string).split(",")[1] || "");
        reader.onerror = () => reject(new Error(t("common.readFailed")));
        reader.readAsDataURL(f);
      });

    const readAsText = (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error(t("common.readFailed")));
        reader.readAsText(f, "utf-8");
      });

    const requestPreview = async (f: File, sheetIndex = 0) => {
      const res = await fetch("/api/preview-file", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Token": getAnonClientToken(),
        },
        body: JSON.stringify({
          fileName: f.name,
          file: await readAsBase64(f),
          sheetIndex,
        }),
      });
      const data = await res.json();
      if (cancelled) return;
      if (data.error) throw new Error(data.error);
      if (data.format === "html") {
        setDocHtml(data.html);
      } else if (data.format === "spreadsheet") {
        setDocHtml(data.html);
        setSheetNames(data.sheetNames || []);
        setActiveSheet(data.activeSheet || "");
      } else if (data.format === "unsupported") {
        setError(data.message || t("common.previewUnavailable"));
      }
    };

    (async () => {
      try {
        if (kind === "docx" || kind === "xlsx" || kind === "xls") {
          await requestPreview(file);
        } else if (kind === "csv") {
          setCsvRows(parseCsv(await readAsText(file)));
        } else if (kind === "code" || kind === "text") {
          setTextContent(await readAsText(file));
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : t("common.previewFailed"));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file, t]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const switchSheet = async (index: number) => {
    if (!file) return;
    setIsLoading(true);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve((reader.result as string).split(",")[1] || "");
        reader.onerror = () => reject(new Error(t("common.readFailed")));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/preview-file", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Token": getAnonClientToken(),
        },
        body: JSON.stringify({ fileName: file.name, file: base64, sheetIndex: index }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (data.html) setDocHtml(data.html);
      setActiveSheet(data.activeSheet || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("common.sheetFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  if (sources && sources.length > 0) {
    return (
      <div className="flex h-full flex-col overflow-y-auto p-4">
        <p className="px-1 pb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[#9a9a9a]">
          {t("sources.referenced", { count: sources.length })}
        </p>
        <div className="space-y-2">
          {sources.map((source, i) => {
            // Publisher first: an aggregator's host is never what to show.
            const domain =
              source.publisherDomain || source.domain || getDomain(source.url);
            return (
              <a
                key={`${source.url}-${i}`}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 rounded-md border border-[#333333] bg-[#121212] px-3 py-2.5 transition-all hover:border-[#d4d4d4] dc-l-adh hover:bg-[#1a1a1a]"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#242424]">
                  <SourceFavicon
                    url={source.url}
                    favicon={source.favicon}
                    domain={domain}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[#d4d4d4] group-hover:text-[#f5f5f5]">
                    {source.title || domain}
                  </p>
                  <p className="truncate text-[11px] text-[#9a9a9a]">{domain}</p>
                  {source.snippet && (
                    <p className="dc-source-snippet mt-1 line-clamp-3 text-[11px] leading-relaxed text-[#9a9a9a]">
                      {source.snippet}
                    </p>
                  )}
                </div>
                <ExternalLink
                  size={14}
                  className="shrink-0 text-[#9a9a9a] transition group-hover:text-[#d4d4d4] dc-l-gh"
                />
              </a>
            );
          })}
        </div>
      </div>
    );
  }

  if (!file) return null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-[#d4d4d4] dc-l-a" />
        <span className="ml-3 text-[#9a9a9a]">{t("common.loadingPreview")}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <AlertCircle size={36} className="text-[#9a9a9a]" />
        <p className="text-sm text-[#9a9a9a]">{error}</p>
      </div>
    );
  }

  const kind = classifyFile(file);
  const meta = FILE_META[kind];
  const lines = textContent.split("\n");

  switch (kind) {
    case "pdf":
      return <PdfPreview file={file} />;

    case "image":
      return (
        <div className="grid h-full place-items-center overflow-auto p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={objectUrl || undefined}
            alt={file.name}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        </div>
      );

    case "video":
      return (
        <div className="grid h-full place-items-center overflow-auto p-4">
          <video
            src={objectUrl || undefined}
            controls
            className="max-h-full max-w-full rounded-lg"
          />
        </div>
      );

    case "audio":
      return (
        <div className="grid h-full place-items-center p-4">
          <div className="w-full max-w-md rounded-md border border-[#333333] bg-[#121212] p-6">
            <audio src={objectUrl || undefined} controls className="w-full" />
          </div>
        </div>
      );

    case "docx":
      return (
        <div className="h-full overflow-auto bg-[#121212]">
          {/* Inner wrapper centered via auto margins; it can grow taller
              than the panel so the whole document is always scrollable. */}
          <div className="min-h-full w-fit min-w-full px-4 py-6 mx-auto">
            {/* Render the converted .docx as a clean Word-style page */}
            <div
              className="doc-page w-full max-w-[820px] rounded-md bg-white p-8 text-[#1a1a1a] shadow-2xl"
              dangerouslySetInnerHTML={{ __html: docHtml || "" }}
            />
          </div>
        </div>
      );

    case "xlsx":
    case "xls":
      return (
        <div className="flex h-full min-h-0 flex-col">
          {sheetNames.length > 1 && (
            <div className="flex items-center gap-1 border-b border-[#333333] px-3 py-2">
              {sheetNames.map((name, i) => (
                <button
                  key={name}
                  onClick={() => switchSheet(i)}
                  className={`rounded-md px-2.5 py-1 text-[11px] transition ${
                    activeSheet === name
                      ? "bg-[#3a3a3a]/15 dc-l-at text-[#d4d4d4] dc-l-a"
                      : "text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4]"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {/* sheet_to_html output (table with inline styles) */}
            <div
              className="inline-block max-w-full overflow-hidden rounded-lg shadow-xl"
              dangerouslySetInnerHTML={{ __html: docHtml || "" }}
            />
          </div>
        </div>
      );

    case "csv":
      return (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-[12px]">
            <tbody>
              {csvRows.map((row, i) => (
                <tr
                  key={i}
                  className={
                    i === 0 ? "bg-[#121212]" : "odd:bg-transparent even:bg-[#121212]"
                  }
                >
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      className={`max-w-[320px] truncate whitespace-nowrap border-b border-[#333333] px-3 py-1.5 ${
                        i === 0 ? "font-medium text-[#d4d4d4]" : "text-[#d4d4d4]"
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "code":
    case "text":
      return (
        <div className="h-full overflow-auto">
          <pre className="min-h-full bg-[#121212] p-4 font-mono text-[12px] leading-6 text-[#d4d4d4]">
            {lines.map((line, i) => (
              <div key={i} className="flex">
                <span className="w-10 shrink-0 select-none pr-4 text-right text-[#9a9a9a] tabular-nums">
                  {i + 1}
                </span>
                <span className="flex-1 whitespace-pre-wrap break-words">
                  {line || " "}
                </span>
              </div>
            ))}
          </pre>
        </div>
      );

    default:
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
          <File size={44} className="text-[#9a9a9a]" />
          <div>
            <p className="text-sm font-medium text-[#d4d4d4]">{file.name}</p>
            <p className="mt-1 text-xs text-[#9a9a9a]">
              {meta.label} • {formatFileSize(file.size)}
            </p>
            <p className="mt-3 text-xs text-[#9a9a9a]">
              {t("common.previewUnavailable")}
            </p>
          </div>
        </div>
      );
  }
});

export default FilePreviewBody;