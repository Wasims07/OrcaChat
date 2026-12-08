"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Copy, Check, Play } from "lucide-react";
import { useT } from "@/lib/i18n";

// prism-light (tree-shaken) instead of full Prism — the full build ships ALL
// languages (~700KB) bundled into the markdown chunk. Here only the common
// languages used by model output are registered; anything else renders as
// plain <code> with zero extra cost.
//
// This whole module is dynamically imported by MarkdownRenderer, so these
// grammars are only fetched once a response actually contains a fenced code
// block. Prose-only replies never pay for them.
import PrismLight from "react-syntax-highlighter/dist/esm/prism-light";
const SyntaxHighlighter = PrismLight;
import { vscDarkPlus, vs } from "react-syntax-highlighter/dist/esm/styles/prism";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import shell from "react-syntax-highlighter/dist/esm/languages/prism/shell-session";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import docker from "react-syntax-highlighter/dist/esm/languages/prism/docker";
import csharp from "react-syntax-highlighter/dist/esm/languages/prism/csharp";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";

// Aliases models actually emit in code fences — resolved from the local map.
const ALIASES: Record<string, string> = {
  js: "javascript", ts: "typescript", py: "python", sh: "bash",
  "zsh": "bash", md: "markdown", yml: "yaml", "c++": "cpp",
  "c#": "csharp", cs: "csharp", shell: "bash", shellscript: "bash",
  html: "markup", xml: "markup", svg: "markup",
};

function registerLanguages() {
  const defs: Record<string, unknown> = {
    markup, javascript, jsx, typescript, tsx, python, bash, shell, json,
    markdown, java, cpp, go, rust, sql, yaml, css, docker, csharp, c,
  };
  for (const [name, def] of Object.entries(defs)) {
    SyntaxHighlighter.registerLanguage(name, def as never);
  }
  for (const [alias, target] of Object.entries(ALIASES)) {
    const def = defs[target];
    if (def) SyntaxHighlighter.registerLanguage(alias, def as never);
  }
}
registerLanguages();

const RUNNABLE_LANGUAGES = new Set(["javascript", "js", "typescript", "ts", "jsx", "tsx"]);

export default function CodeBlock({
  language,
  code,
  isLight,
}: {
  language: string;
  code: string;
  isLight: boolean;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const runCleanupRef = useRef<(() => void) | null>(null);

  // Tear down an in-flight run if the block unmounts (chat switched, message
  // deleted) before the sandbox reports back or the timeout fires.
  useEffect(() => () => runCleanupRef.current?.(), []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      console.error("Failed to copy");
    }
  };

  const handleRun = useCallback(() => {
    setRunning(true);
    setOutput(null);

    const iframe = iframeRef.current;
    if (!iframe) {
      setRunning(false);
      return;
    }

    const sandboxHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script>
(function() {
  var logs = [];
  var originalLog = console.log;
  var originalError = console.error;
  var originalWarn = console.warn;

  function format(value) {
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "object") {
      try { return JSON.stringify(value, null, 2); } catch { return String(value); }
    }
    return String(value);
  }

  console.log = function() {
    var args = Array.prototype.slice.call(arguments).map(format);
    logs.push(args.join(" "));
    originalLog.apply(console, arguments);
  };
  console.error = function() {
    var args = Array.prototype.slice.call(arguments).map(format);
    logs.push("[error] " + args.join(" "));
    originalError.apply(console, arguments);
  };
  console.warn = function() {
    var args = Array.prototype.slice.call(arguments).map(format);
    logs.push("[warn] " + args.join(" "));
    originalWarn.apply(console, arguments);
  };

  window.onerror = function(msg, url, line, col) {
    logs.push("[error] " + msg + " (line " + line + ")");
    return true;
  };

  try {
    ${code}
  } catch (e) {
    logs.push("[error] " + e.message);
  }

  parent.postMessage({ type: "code-output", logs: logs }, "*");
})();
<\/script>
</body>
</html>`;

    const handleMessage = (event: MessageEvent) => {
      // Only the sandbox iframe we just started is allowed to report output.
      // Any other frame on the page can postMessage this window, so matching on
      // the shape of the message alone lets a third party write whatever it
      // likes into the block's Output panel.
      if (event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== "object" || data.type !== "code-output") return;
      // The payload crosses a trust boundary, so validate it rather than
      // assuming the shape: `logs` was dereferenced and `.join`ed blindly, and
      // a missing or non-array value threw a TypeError inside the listener.
      const logs = Array.isArray(data.logs) ? data.logs : [];
      setOutput(logs.map((l: unknown) => String(l ?? "")).join("\n") || t("code.noOutput"));
      setRunning(false);
      window.removeEventListener("message", handleMessage);
    };

    iframe.srcdoc = sandboxHtml;
    window.addEventListener("message", handleMessage);

    // Teardown for this run only. Held in a ref so unmounting mid-run can
    // cancel it: the listener and the 5s timer both outlive the component
    // otherwise, and the timer's setState fires on a component that is gone.
    const cleanup = () => {
      window.removeEventListener("message", handleMessage);
      clearTimeout(timer);
      runCleanupRef.current = null;
    };
    const timer = setTimeout(() => {
      setRunning(false);
      setOutput(t("code.noOutput"));
      cleanup();
    }, 5000);
    runCleanupRef.current = cleanup;
  }, [code, t]);

  const isRunnable = RUNNABLE_LANGUAGES.has(language.toLowerCase());

  return (
    <div className="dc-code-block my-4 rounded-md border border-[#333333] shadow-[0_8px_24px_rgba(0, 0, 0, 0.24)] bg-[#121212] overflow-hidden">
      <div className="dc-code-head flex items-center justify-between px-4 py-2 bg-[#242424] border-b border-[#333333]">
        <span className="dc-code-lang text-[11px] font-mono text-[#9a9a9a] uppercase tracking-wide">
          {language}
        </span>
        <div className="flex items-center gap-2">
          {isRunnable && (
            <button
              onClick={handleRun}
              disabled={running}
              className="dc-code-copy flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] text-[#9a9a9a] transition hover:bg-[#333333] hover:text-[#d4d4d4] disabled:opacity-50"
            >
              <Play size={13} className={running ? "animate-pulse" : ""} />
              <span>{running ? t("code.running") : t("code.run")}</span>
            </button>
          )}
          <button
            onClick={handleCopy}
            className="dc-code-copy flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] text-[#9a9a9a] transition hover:bg-[#333333] hover:text-[#d4d4d4]"
          >
            {copied ? (
              <>
                <Check size={13} className="text-[#d4d4d4] dc-l-a" />
                <span>{t("code.copied")}</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                <span>{t("code.copy")}</span>
              </>
            )}
          </button>
        </div>
      </div>
      <SyntaxHighlighter
        language={language}
        style={isLight ? vs : vscDarkPlus}
        customStyle={{
          margin: 0,
          padding: "16px 16px 24px 16px",
          background: "transparent",
          fontSize: "13px",
          lineHeight: "1.6",
        }}
        codeTagProps={{
          style: {
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          },
        }}
      >
        {code}
      </SyntaxHighlighter>
      {output !== null && (
        <div className="border-t border-[#333333] bg-[#0a0a0a] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#9a9a9a] mb-1.5">
            {t("code.output")}
          </div>
          <pre className="text-[12px] font-mono text-[#d4d4d4] whitespace-pre-wrap break-words leading-relaxed">
            {output}
          </pre>
        </div>
      )}
      <iframe
        ref={iframeRef}
        sandbox="allow-scripts"
        className="hidden"
        title={t("code.sandboxTitle")}
      />
    </div>
  );
}