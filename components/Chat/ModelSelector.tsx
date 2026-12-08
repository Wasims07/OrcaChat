"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Cpu, Plus, Trash2, Search, Check, X, ChevronDown } from "lucide-react";

import {
  getCustomModels,
  removeCustomModel,
  describeProvider,
} from "@/lib/modelStore";
import { useT } from "@/lib/i18n";
import { ORCA_AUTO_ID, ORCA_GROQ_ID, sharedPoolFor } from "@/lib/baseModels";

export type ModelOption = {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  apiKey?: string;
  baseUrl?: string;
  custom?: boolean;
  hint?: string;
};

type ModelSelectorProps = {
  selectedModelId?: string;
  onModelChange?: (model: {
    modelId: string;
    apiKey?: string;
    baseUrl?: string;
    name: string;
  }) => void;
};

// Synthetic id for the built-in shared rows. Not a real model id, so it can
// never collide with a saved entry.
const BASE_MODEL_ID = "__base__";

const ORCA_PROVIDER = "Orca · free shared model";
const GROQ_PROVIDER = "Orca · Groq shared keys";

/**
 * Each shared pool is ONE row, never one row per underlying model.
 *
 * Every entry behind "Orca O" is an OpenRouter id and every entry behind
 * "Orca G" is a Groq id, so listing them individually would expose only routing
 * detail the user cannot act on. Both pools auto-select the fastest healthy
 * model and fail over among their OWN keys — they never cross to the other
 * provider, because each key is only valid at the host that issued it. Choosing
 * the model is how you choose the provider.
 *
 * The sent ids are sentinels, NOT pool members: orderBaseModels() doesn't
 * recognise them and therefore sends the plain ordered pool, and sharedPoolFor()
 * reads them to decide which provider to use.
 */
function buildOrcaOptions(t: ReturnType<typeof useT>): ModelOption[] {
  return [
    {
      id: `${BASE_MODEL_ID}:openrouter`,
      name: "Orca V1",
      provider: ORCA_PROVIDER,
      modelId: ORCA_AUTO_ID,
      hint: t("model.hint.orcaO"),
      custom: false,
    },
    {
      id: `${BASE_MODEL_ID}:groq`,
      name: "Orca V2",
      provider: GROQ_PROVIDER,
      modelId: ORCA_GROQ_ID,
      hint: t("model.hint.orcaG"),
      custom: false,
    },
  ];
}

/** A picker row plus the section header it sits under. */
type Row =
  | { kind: "header"; id: string; label: string }
  | { kind: "model"; id: string; option: ModelOption };

async function toOptions(): Promise<ModelOption[]> {
  const customs = (await getCustomModels()).map((m) => ({
    id: m.id,
    name: m.name,
    provider: describeProvider(m.modelId),
    modelId: m.modelId,
    apiKey: m.apiKey,
    baseUrl: m.baseUrl,
    custom: true,
  }));
  return customs;
}

/**
 * Rank a row against the query the way a command palette should: prefix beats
 * word-start beats plain substring, and a contiguous run beats scattered
 * characters. Returns -1 when the text doesn't match at all.
 */
function score(text: string, query: string): number {
  if (!query) return 0;
  const t = text.toLowerCase();
  const q = query.toLowerCase();

  const direct = t.indexOf(q);
  if (direct === 0) return 1000;
  if (direct > 0) return /\b/.test(t[direct - 1]) ? 700 - direct : 500 - direct;

  // Subsequence fallback: every query char in order, scored by how tight the run is.
  let ti = 0;
  let first = -1;
  let last = -1;
  let hits = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    if (first === -1) first = found;
    last = found;
    ti = found + 1;
    hits += 1;
  }
  if (hits === 0) return -1;
  const spread = last - first + 1;
  return 300 - spread - (first > 0 ? 0 : 20);
}

function rankOption(option: ModelOption, query: string): number {
  if (!query) return 0;
  return Math.max(
    score(option.name, query),
    score(option.provider, query),
    score(option.modelId, query),
    score(`${option.provider}/${option.modelId}`, query)
  );
}

export default function ModelSelector({
  selectedModelId,
  onModelChange = () => {},
}: ModelSelectorProps) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedId, setSelectedId] = useState(selectedModelId || "");
  const [seenPropId, setSeenPropId] = useState(selectedModelId);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(-1);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Adjust during render rather than in an effect: the parent restores a
  // previously saved model on mount, and mirroring it via useEffect would
  // paint one frame with the wrong model and trip the setState-in-effect rule.
  if (selectedModelId !== seenPropId) {
    setSeenPropId(selectedModelId);
    if (selectedModelId) setSelectedId(selectedModelId);
  }

  const orcaOptions = useMemo(() => buildOrcaOptions(t), [t]);


  // ✅ Refresh saved models when the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    toOptions().then((opts) => {
      if (!active) return;
      setModels(opts);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [isOpen]);

  // Rows are rebuilt per open (saved models) and per query (filter), so the
  // cursor is clamped rather than stored against a stale list.
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];

    // Row ids are namespaced BY SECTION so two sections can never collide.
    const push = (label: string, options: ModelOption[]) => {
      if (!options.length) return;
      out.push({ kind: "header", id: `h:${label}`, label });
      for (const o of options) {
        out.push({ kind: "model", id: `m:${label}:${o.id}`, option: o });
      }
    };

    const q = query.trim();

    const orca = orcaOptions
      .map((o) => ({ o, s: rankOption(o, q) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.o);
    for (const o of orca) out.push({ kind: "model", id: `m:orca:${o.id}`, option: o });

    return out;
  }, [orcaOptions, models, query]);

  const modelRows = useMemo(
    () => rows.filter((r): r is Extract<Row, { kind: "model" }> => r.kind === "model"),
    [rows]
  );

  // A raw provider/model slug that matches nothing local is offered as a
  // one-off row rather than silently doing nothing, so pasting an id always
  // works. opencode-style IDs (provider/model) are the common case.
  const trimmedQuery = query.trim();
  const showPasteRow =
    trimmedQuery.includes("/") &&
    !modelRows.some(
      (r) => r.option.modelId.toLowerCase() === trimmedQuery.toLowerCase()
    );

  const effectiveRows = useMemo<Row[]>(() => {
    if (!showPasteRow) return rows;
    return [
      ...rows,
      {
        kind: "model",
        id: "m:__ad-hoc__:paste",
        option: {
          id: `ad-hoc:${trimmedQuery}`,
          name: trimmedQuery.split("/").pop() || trimmedQuery,
          provider: describeProvider(trimmedQuery),
          modelId: trimmedQuery,
          custom: false,
        },
      },
    ];
  }, [rows, showPasteRow, trimmedQuery]);

  // The cursor walks selectable rows only — section headers are skipped
  // entirely, so this is a position in `selectable`, not in `effectiveRows`.
  const selectable = useMemo(
    () =>
      effectiveRows
        .map((r, i) => ({ r, i }))
        .filter((x): x is { r: Extract<Row, { kind: "model" }>; i: number } =>
          x.r.kind === "model"
        ),
    [effectiveRows]
  );

  // Which row represents the current selection. Anything that isn't one of the
  // user's saved models is a shared row — including a pool id left over from
  // before the picker collapsed each pool into one row, which must still map to
  // the right provider rather than silently snapping to Orca O.
  const selectedOption = useMemo(() => {
    const inSaved = models.find((m) => m.modelId === selectedId);
    if (inSaved) return inSaved;
    const pool = sharedPoolFor(selectedId);
    if (pool === "groq") return orcaOptions[1];
    return orcaOptions[0];
  }, [models, selectedId, orcaOptions]);

  // Index of the currently selected model, so opening the palette lands on what
  // is already in use rather than row 0.
  const activeIndex = useMemo(() => {
    const sel = selectable.findIndex((x) => x.r.option.id === selectedOption.id);
    if (sel >= 0) return sel;
    return selectable.length ? 0 : -1;
  }, [selectable, selectedOption]);

  // cursor === -1 means "follow the current selection". Arrow keys move it off
  // that sentinel and it stays where the user put it until the dialog reopens.
  const cursorIndex = cursor < 0 ? activeIndex : cursor;
  const cursorRowId =
    cursorIndex >= 0 ? selectable[cursorIndex]?.r.id : undefined;

  useEffect(() => {
    if (!isOpen) return;
    const el = listRef.current?.querySelector('[data-cursor="true"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [cursorIndex, isOpen]);

  const close = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setCursor(-1);
  }, []);

  // Outside press closes the panel. The panel is portalled-free but positioned
  // `fixed`, so both the trigger and the panel itself are checked by hand.
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [isOpen, close]);

  const commit = (model: ModelOption) => {
    setSelectedId(model.modelId);
    onModelChange({
      modelId: model.modelId,
      apiKey: model.apiKey,
      baseUrl: model.baseUrl,
      name: model.name,
    });
  };

  const choose = (model: ModelOption) => {
    commit(model);
    close();
  };

  const handleDelete = async (model: ModelOption) => {
    await removeCustomModel(model.id);
    const remaining = models.filter((m) => m.id !== model.id);
    setModels(remaining);
    if (model.id === selectedOption.id) {
      // Fall back to a shared pool rather than leaving no selection at all.
      const next = remaining[0];
      if (next) commit(next);
      else commit(orcaOptions[0]);
    }
  };

  const openManager = () => {
    close();
    window.dispatchEvent(new Event("open-models-manager"));
  };

  const move = (delta: number) => {
    const count = selectable.length;
    if (!count) return;
    setCursor((i) => {
      const start = i < 0 ? (activeIndex >= 0 ? activeIndex : 0) : i;
      return (((start + delta) % count) + count) % count;
    });
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
      return;
    }
    if (e.key === "Home" && query) {
      e.preventDefault();
      setCursor(0);
      return;
    }
    if (e.key === "End" && query) {
      e.preventDefault();
      setCursor(selectable.length - 1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const row = selectable[cursorIndex]?.r;
      if (row) choose(row.option);
      return;
    }
    if (e.key === "Escape") {
      // First Esc clears the query, second closes — the standard palette feel.
      e.preventDefault();
      e.stopPropagation();
      if (query) setQuery("");
      else close();
    }
  };

  const onDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const openPalette = () => {
    if (isOpen) {
      close();
      return;
    }
    setCursor(-1);
    // Anchor the panel to the trigger: right-aligned with the button and just
    // below it, clamped to the viewport so it never runs off-screen.
    const b = triggerRef.current?.getBoundingClientRect();
    const iw = window.innerWidth;
    const ih = window.innerHeight;
    const w = Math.min(500, iw - 16);
    const left = Math.max(8, Math.min((b?.right ?? iw) - w - 120, iw - w - 8));
    // Flip above the button when there isn't room below.
    const bottom = Math.max(8, ih - (b?.top ?? 0) + 4);
    setPos({ left, bottom });
    setIsOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPalette}
        className="dc-model-btn group flex h-9 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium text-[#9a9a9a] transition-all hover:bg-[#242424] hover:text-[#d4d4d4]"
        title={t("model.select")}
      >
        {/* Fixed width, not max-width: the label text changes length with the
            selection, and a content-sized button inside this right-aligned
            header row (ml-auto) would drag the controls beside it sideways every
            time the model changed. Wider than the old 96px because pool model
            names ("Nemotron 3 Super") are longer; longer names still ellipsize
            here and stay fully readable in the dropdown. */}
        <span className="w-[80px] shrink-0 truncate text-left">
          {selectedOption ? selectedOption.name : t("model.baseModel")}
        </span>
      </button>

      {isOpen && (
        <>
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t("model.select")}
            onKeyDown={onDialogKeyDown}
            style={pos ? { left: pos.left, bottom: pos.bottom } : undefined}
            className="dc-selector-dropdown fixed z-[210] flex max-h-[min(460px,calc(100vh-80px))] w-[min(220px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border border-[#333333] bg-[#121212]"
          >
            {/* Search row */}
            <div className="flex shrink-0 items-center gap-2.5 border-b border-[#242424] px-3.5">
              <Search size={15} className="shrink-0 text-[#7a7a7a]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder={t("model.searchPlaceholder")}
                spellCheck={false}
                autoComplete="off"
                className="dc-model-search h-12 w-full bg-transparent text-[13.5px] text-[#f5f5f5] placeholder:text-[#7a7a7a] outline-none"
              />
              <button
                type="button"
                onClick={close}
                aria-label={t("model.close")}
                className="shrink-0 rounded-md p-1 text-[#7a7a7a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
              >
                <X size={14} />
              </button>
            </div>

            {/* Results */}
            <div
              ref={listRef}
              className="chat-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2"
            >
              {effectiveRows.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <p className="text-[13px] text-[#9a9a9a]">{t("model.noMatches")}</p>
                  <p className="mt-1 text-[11.5px] text-[#7a7a7a]">
                    {t("model.noMatchesHint")}
                  </p>
                </div>
              ) : (
                effectiveRows.map((row) =>
                  row.kind === "header" ? (
                    <div
                      key={row.id}
                      className="dc-dd-label px-2 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#7a7a7a]"
                    >
                      {row.label}
                    </div>
                  ) : (
                    <div
                      key={row.id}
                      data-cursor={cursorRowId === row.id}
                      onMouseMove={() => {
                        const i = selectable.findIndex((x) => x.r.id === row.id);
                        if (i >= 0) setCursor(i);
                      }}
                      className={`dc-dd-item group flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 transition ${
                        cursorRowId === row.id
                          ? "border-[#d4d4d4]/40 dc-l-ad-soft bg-[#3a3a3a]/[0.08] dc-l-at"
                          : "border-transparent"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => choose(row.option)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Check
                          size={13}
                          strokeWidth={2.4}
                          className={`shrink-0 ${
                            row.option.id === selectedOption.id
                              ? "text-[#e5e5e5] dc-l-a"
                              : "text-transparent"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="dc-dd-name block truncate text-[13px] font-medium text-[#f5f5f5]">
                            {row.option.name}
                          </span>

                        </span>
                        {/* The provider/model id is only meaningful for the
                            user's own keyed models — the Orca row's upstream
                            provider is exactly what we don't surface. */}
                        {row.option.custom && (
                          <span className="dc-dd-sub hidden max-w-[45%] shrink-0 truncate text-[10.5px] text-[#7a7a7a] sm:block">
                            {row.option.provider}/{row.option.modelId}
                          </span>
                        )}
                      </button>

                      {row.option.custom && (
                        <button
                          type="button"
                          onClick={() => handleDelete(row.option)}
                          className="shrink-0 rounded-md p-1.5 text-[#7a7a7a] opacity-0 transition hover:bg-[#3a3a3a]/10 hover:text-[#f5f5f5] group-hover:opacity-100"
title={t("models.removeNamed", { name: row.option.name })}
                           aria-label={t("models.removeNamed", { name: row.option.name })}
                        >
                          <Trash2 size={13} strokeWidth={1.7} />
                        </button>
                      )}
                    </div>
                  )
                )
              )}


            </div>

            {/* Footer: add-a-key action */}
            <div className="flex shrink-0 items-center gap-2 border-t border-[#242424] px-2 py-2">

            <button
              type="button"
              onClick={openManager}
              className="dc-dd-footer flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-[#242424]"
            >
              <span className="dc-dd-icon flex h-5 w-5 items-center justify-center rounded-md">
                <Plus size={12} />
              </span>
              <span className="dc-dd-name text-[12px] font-medium text-[#d4d4d4]">
                {t("model.addKey")}
              </span>
            </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}