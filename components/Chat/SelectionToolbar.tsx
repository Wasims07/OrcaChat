"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Check, Volume2, Search, Square } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * Floating action bar for the current text selection.
 *
 * Scope is deliberately narrow: it only appears when the selection sits inside
 * an element tagged with `data-selectable-msg`, which the message list puts on
 * user bubbles and AI responses. Everything else on the page — the sidebar,
 * preview panes, search boxes, the composer — is ignored, so selecting text
 * there never spawns this bar.
 *
 * Rendering is a single fixed-position node, so it is mounted once at the chat
 * level rather than per message.
 */

const SELECTABLE = "[data-selectable-msg]";

type Anchor = { left: number; top: number };

/**
 * Where to hang the bar. Uses the LAST client rect so a multi-line selection
 * anchors to the end of the highlight (where the user's eye is finishing)
 * instead of the union box, which would float the bar in the middle of the
 * paragraph.
 */
function anchorFromSelection(sel: Selection): Anchor | null {
  if (sel.rangeCount === 0 || sel.isCollapsed) return null;

  const range = sel.getRangeAt(0);
  // A selection that reaches outside a message (started in prose, ended in the
  // sidebar) has a common ancestor above the message — reject it.
  const host = range.commonAncestorContainer;
  const hostEl =
    host.nodeType === Node.ELEMENT_NODE
      ? (host as Element)
      : host.parentElement;
  if (!hostEl?.closest(SELECTABLE)) return null;

  const rects = Array.from(range.getClientRects()).filter(
    (r) => r.width > 0 || r.height > 0
  );
  if (!rects.length) return null;
  const rect = rects[rects.length - 1];

  return {
    left: rect.left + rect.width / 2,
    top: rect.top,
  };
}

export default function SelectionToolbar() {
  const t = useT();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirrors of `text` / `speaking` for the selection listener, which must not
  // re-subscribe (and re-fire cancel) every time either changes.
  const textRef = useRef("");
  const speakingRef = useRef(false);

  const stopSpeaking = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    // Chromium parks utterances longer than ~15s in a paused state that a bare
    // cancel() does not clear (crbug.com/1251164), so the old passage keeps
    // talking. Cycling pause -> resume, then flushing the queue with a
    // zero-length utterance, reliably silences it.
    synth.pause();
    synth.resume();
    synth.speak(new SpeechSynthesisUtterance(""));
    synth.cancel();
    speakingRef.current = false;
    setSpeaking(false);
  }, []);

  const hide = useCallback(() => {
    setAnchor(null);
    setCopied(false);
    // Losing the selection ends the reading — a voice that outlives the bar
    // that started it can't be stopped from the UI.
    if (speakingRef.current) stopSpeaking();
  }, [stopSpeaking]);

  // Document-level so the bar survives re-renders of the message it points at
  // (streaming replies re-render constantly). `selectionchange` fires per
  // pixel during a drag, so reads are coalesced into one animation frame.
  useEffect(() => {
    const sync = () => {
      if (frame.current !== null) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        const sel = window.getSelection();
        const a = sel ? anchorFromSelection(sel) : null;
        if (!sel || !a) {
          hide();
          return;
        }
        const selected = sel.toString().trim();
        if (!selected) {
          hide();
          return;
        }
        // Dragging to a different passage while the old one is still talking
        // must stop it, otherwise the voice reads on with nothing on screen to
        // control. Comparing against the ref keeps this listener stable.
        if (speakingRef.current && selected !== textRef.current) {
          stopSpeaking();
        }
        textRef.current = selected;
        setText(selected);
        setAnchor(a);
      });
    };

    document.addEventListener("selectionchange", sync);
    return () => {
      document.removeEventListener("selectionchange", sync);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [hide, stopSpeaking]);

  // Any of these invalidates the selection. `mousedown` is the important one:
  // clicking anywhere, including inside this bar, would otherwise leave a
  // selection alive and the bar stuck on screen.
  useEffect(() => {
    if (!anchor) return;
    const dismiss = (e: Event) => {
      // Presses that land on the bar itself are handled by its own buttons.
      if (e.target instanceof Node && barRef.current?.contains(e.target)) return;
      hide();
    };
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", dismiss);
    // Scrolling moves the text out from under a fixed-position bar.
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("scroll", hide, true);
    };
  }, [anchor, hide]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      // Leaving the chat (or unmounting the toolbar) must not leave a voice
      // reading on with no way to reach it.
      stopSpeaking();
    },
    [stopSpeaking]
  );

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (insecure origin, denied permission). The
      // selection is still intact, so the user can copy with the keyboard.
      console.error("Unable to copy selection");
    }
  }, [text]);

  const handleSpeak = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    // Pressing the button again while it's talking is a stop.
    if (speakingRef.current) {
      stopSpeaking();
      return;
    }
    // Cancel first: repeated taps on a long selection would otherwise queue up
    // and read the text several times over.
    stopSpeaking();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    const voice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang?.startsWith("en"));
    if (voice) utterance.voice = voice;
    speakingRef.current = true;
    setSpeaking(true);
    // Chrome occasionally drops `onend` (tab throttling, a cancelled queue), so
    // the speaking flag is cleared defensively rather than trusted to fire.
    const done = () => {
      if (!speakingRef.current) return;
      speakingRef.current = false;
      setSpeaking(false);
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  }, [text, stopSpeaking]);

  if (!anchor) return null;

  // Flip below the line when there isn't headroom above it.
  const above = anchor.top - 40;
  const placeBelow = above < 8;

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label={t("selection.label")}
      style={{
        left: anchor.left,
        top: placeBelow ? anchor.top + 24 : above,
        transform: "translateX(-50%)",
      }}
      // Keep the native selection alive: the default mousedown would collapse
      // it before the click handler ever runs, so Copy would have nothing left.
      onMouseDown={(e) => e.preventDefault()}
      className="dc-sel-bar fixed z-[240] flex items-center gap-0.5 rounded-lg border border-[#333333] bg-[#121212] p-1 shadow-[0_8px_28px_rgba(0, 0, 0, 0.6)]"
    >
      <button
        type="button"
        onClick={handleCopy}
        title={t("selection.copy")}
        className="dc-sel-btn flex h-7 items-center gap-1.5 rounded-md px-2 text-[11.5px] font-medium"
      >
        {copied ? (
          <Check size={12} strokeWidth={2.4} className="text-[#d4d4d4] dc-l-a" />
        ) : (
          <Copy size={12} strokeWidth={1.8} />
        )}
        <span>{copied ? t("common.copied") : t("common.copy")}</span>
      </button>

      <button
        type="button"
        onClick={handleSpeak}
        title={speaking ? t("selection.stopReading") : t("selection.readAloud")}
        aria-pressed={speaking}
        className={`dc-sel-btn flex h-7 items-center gap-1.5 rounded-md px-2 text-[11.5px] font-medium ${
          speaking ? "text-[#e5e5e5] dc-l-a" : ""
        }`}
      >
        {speaking ? (
          <Square size={11} strokeWidth={2.4} />
        ) : (
          <Volume2 size={12} strokeWidth={1.8} />
        )}
        <span>{speaking ? t("selection.stop") : t("selection.readAloud")}</span>
      </button>

      {/* Placeholder for search-the-selection. Rendered, deliberately inert. */}
      <button
        type="button"
        disabled
        title={t("selection.searchSoon")}
        className="dc-sel-btn flex h-7 cursor-not-allowed items-center gap-1.5 rounded-md px-2 text-[11.5px] font-medium opacity-55"
      >
        <Search size={12} strokeWidth={1.8} />
        <span>{t("selection.search")}</span>
      </button>
    </div>
  );
}