"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useEditor, EditorContent, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Braces,
  Link as LinkIcon,
  Image as ImageIcon,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Heading1,
  Heading2,
  Heading3,
  Minus,
  Undo2,
  Redo2,
} from "lucide-react";
import { useT } from "@/lib/i18n";

// Notes are stored as Markdown (matches what `marked`/preview already consume).
// The editor is WYSIWYG: marked converts markdown → HTML to seed TipTap, and
// every edit round-trips back to markdown via Turndown (with GFM tables/tasks).
const htmlToMarkdown = (() => {
  const service = new TurndownService({
    headingStyle: "atx",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    fence: "```",
    emDelimiter: "*",
    strongDelimiter: "**",
    linkStyle: "inlined",
  });
  service.use(gfm);
  return (html: string) => service.turndown(html).replace(/\n{3,}/g, "\n\n").trim();
})();

function mdToHtml(source: string, parser: Marked): string {
  const trimmed = source.trim();
  if (!trimmed) return "";
  return (parser.parse(trimmed) as string).replace(/^<p><\/p>/, "").trim();
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-all ${
        active
          ? "bg-[#3a3a3a]/20 dc-l-at text-[#ffffff] dc-l-a"
          : "text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4]"
      }`}
    >
      {children}
    </button>
  );
}

const GROUP_SEPARATOR = <span className="mx-1 h-5 w-px shrink-0 bg-[#242424]" />;

type UrlPopoverProps = {
  initialValue: string;
  placeholder: string;
  onInsert: (value: string) => void;
  onClose: () => void;
};

// Small inline popover pinned to the right end of the toolbar — just a URL
// field and a single Insert button.
function UrlPopover({ initialValue, placeholder, onInsert, onClose }: UrlPopoverProps) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={rootRef}
      className="absolute right-2 top-full z-[60] mt-1 flex w-[300px] items-center gap-1.5 rounded-md border border-[#333333] bg-[#121212] p-1.5 shadow-xl"
    >
      <input
        ref={inputRef}
        type="url"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        aria-label={t("editor.url")}
        className="h-8 min-w-0 flex-1 rounded-md border border-[#333333] bg-[#0a0a0a] px-2.5 text-[13px] text-[#f5f5f5] outline-none transition placeholder:text-[#7a7a7a] focus:border-[#d4d4d4] dc-l-ad"
      />
      <button
        type="button"
        onClick={() => onInsert(value.trim())}
        className="h-8 shrink-0 rounded-md border border-[#d4d4d4] dc-l-ad bg-[#3a3a3a] dc-l-ab px-3 text-[13px] font-medium text-white transition hover:bg-[#4a4a4a] dc-l-abh"
      >
        {t("editor.insert")}
      </button>
    </div>
  );
}

type RichTextEditorProps = {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
};

export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  autoFocus,
  className,
}: RichTextEditorProps) {
  const t = useT();
  const initialHtml = useMemo(
    () => mdToHtml(value, new Marked({ gfm: true, breaks: true })),
    [value]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: "noopener noreferrer" },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: placeholder || t("notes.bodyPlaceholder"),
      }),
    ],
    content: initialHtml,
    onUpdate: ({ editor }) => onChange(htmlToMarkdown(editor.getHTML())),
    editorProps: {
      attributes: {
        class: "note-prosemirror",
      },
    },
    autofocus: autoFocus ? "end" : false,
    immediatelyRender: false,
  });

  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            strike: editor.isActive("strike"),
            code: editor.isActive("code"),
            codeBlock: editor.isActive("codeBlock"),
            link: editor.isActive("link"),
            h1: editor.isActive("heading", { level: 1 }),
            h2: editor.isActive("heading", { level: 2 }),
            h3: editor.isActive("heading", { level: 3 }),
            bullets: editor.isActive("bulletList"),
            numbers: editor.isActive("orderedList"),
            tasks: editor.isActive("taskList"),
            quote: editor.isActive("blockquote"),
          }
        : null,
  });

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkInitial, setLinkInitial] = useState("");
  const [imageOpen, setImageOpen] = useState(false);

  if (!editor) {
    return (
      <div className={`note-editor flex min-h-0 min-w-0 flex-1 flex-col ${className ?? ""}`}>
        <style>{STYLES}</style>
        <div className="min-h-0 flex-1" />
      </div>
    );
  }

  const openLinkPopover = () => {
    setImageOpen(false);
    setLinkInitial((editor.getAttributes("link").href as string) || "");
    setLinkOpen(true);
  };

  const openImagePopover = () => {
    setLinkOpen(false);
    setImageOpen(true);
  };

  const closePopovers = () => {
    setLinkOpen(false);
    setImageOpen(false);
  };

  const submitLink = (raw: string) => {
    setLinkOpen(false);
    const value = raw.trim();
    if (!value || value === "https://" || value === "http://") {
      if (editor.isActive("link")) {
        editor.chain().focus().extendMarkRange("link").unsetLink().run();
      }
      return;
    }
    const href = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const submitImage = (raw: string) => {
    setImageOpen(false);
    const value = raw.trim();
    if (!value || value === "https://" || value === "http://") return;
    const src = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
    editor.chain().focus().setImage({ src }).run();
  };

  return (
    <div className={`note-editor flex min-h-0 min-w-0 flex-1 flex-col ${className ?? ""}`}>
      <style>{STYLES}</style>

      {/* Formatting toolbar */}
      <div className="relative z-[60] shrink-0">
        <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[#242424] bg-[#121212] px-2 py-1 [scrollbar-width:none]">
        <ToolButton label={t("editor.undo")} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.redo")} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 size={15} strokeWidth={1.8} />
        </ToolButton>

        {GROUP_SEPARATOR}

        <ToolButton label={t("editor.bold")} active={state?.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.italic")} active={state?.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.strikethrough")} active={state?.strike} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough size={15} strokeWidth={1.8} />
        </ToolButton>

        {GROUP_SEPARATOR}

        <ToolButton label={t("editor.inlineCode")} active={state?.code} onClick={() => editor.chain().focus().toggleCode().run()}>
          <Code size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.codeBlock")} active={state?.codeBlock} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
          <Braces size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.link")} active={state?.link} onClick={openLinkPopover}>
          <LinkIcon size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.image")} onClick={openImagePopover}>
          <ImageIcon size={15} strokeWidth={1.8} />
        </ToolButton>

        {GROUP_SEPARATOR}

        <ToolButton label={t("editor.h1")} active={state?.h1} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
          <Heading1 size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.h2")} active={state?.h2} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.h3")} active={state?.h3} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          <Heading3 size={15} strokeWidth={1.8} />
        </ToolButton>

        {GROUP_SEPARATOR}

        <ToolButton label={t("editor.bulletList")} active={state?.bullets} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.numberedList")} active={state?.numbers} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.taskList")} active={state?.tasks} onClick={() => editor.chain().focus().toggleTaskList().run()}>
          <ListChecks size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.quote")} active={state?.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Quote size={15} strokeWidth={1.8} />
        </ToolButton>
        <ToolButton label={t("editor.divider")} onClick={() => editor.chain().focus().setHorizontalRule().run()}>
          <Minus size={15} strokeWidth={1.8} />
        </ToolButton>
        </div>

        {linkOpen && (
          <UrlPopover
            initialValue={linkInitial}
            placeholder={t("editor.linkPlaceholder")}
            onInsert={submitLink}
            onClose={closePopovers}
          />
        )}
        {imageOpen && (
          <UrlPopover
            initialValue=""
            placeholder={t("editor.imagePlaceholder")}
            onInsert={submitImage}
            onClose={closePopovers}
          />
        )}
      </div>

      {/* Editor surface */}
      <EditorContent
        editor={editor}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-width:thin]"
      />
    </div>
  );
}

const STYLES = `
.note-editor .note-prosemirror {
  min-height: 100%;
  padding: 14px 16px 36px;
  font-size: 15px;
  line-height: 1.7;
  color: #d4d4d4;
  caret-color: #d4d4d4;
  outline: none;
  overflow-wrap: anywhere;
}
.note-editor .note-prosemirror p { margin: 0 0 4px; }
.note-editor .note-prosemirror h1 { font-size: 24px; font-weight: 700; color: #f5f5f5; margin: 16px 0 8px; line-height: 1.3; }
.note-editor .note-prosemirror h2 { font-size: 20px; font-weight: 700; color: #f5f5f5; margin: 14px 0 6px; line-height: 1.3; }
.note-editor .note-prosemirror h3 { font-size: 17px; font-weight: 600; color: #f5f5f5; margin: 12px 0 4px; line-height: 1.4; }
.note-editor .note-prosemirror ul { list-style: disc outside; padding-left: 26px; margin: 6px 0; }
.note-editor .note-prosemirror ul ul { list-style: circle; }
.note-editor .note-prosemirror ul ul ul { list-style: square; }
.note-editor .note-prosemirror ol { list-style: decimal outside; padding-left: 26px; margin: 6px 0; }
.note-editor .note-prosemirror ol ol { list-style: lower-alpha; }
.note-editor .note-prosemirror ol ol ol { list-style: lower-roman; }
.note-editor .note-prosemirror li { margin: 3px 0; }
.note-editor .note-prosemirror li::marker { color: #9a9a9a; }
.note-editor .note-prosemirror li > p { margin: 0 0 2px; }
.note-editor .note-prosemirror li > p:last-child { margin: 0; }
.note-editor .note-prosemirror code { background: #242424; padding: 1.5px 5px; border-radius: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #d4d4d4; }
.note-editor .note-prosemirror pre { background: #121212; border: 1px solid #333333; border-radius: 6px; padding: 12px; margin: 8px 0; overflow-x: auto; }
.note-editor .note-prosemirror pre code { background: transparent; padding: 0; }
.note-editor .note-prosemirror blockquote { border-left: 3px solid #d4d4d4; padding-left: 12px; color: #9a9a9a; font-style: italic; margin: 8px 0; }
.note-editor .note-prosemirror hr { border: 0; border-top: 1px solid #333333; margin: 12px 0; }
.note-editor .note-prosemirror a { color: #e5e5e5; text-decoration: underline; }
.note-editor .note-prosemirror img { max-width: 100%; border-radius: 6px; }
.note-editor .note-prosemirror ul[data-type="taskList"] { list-style: none; padding-left: 2px; margin: 6px 0; }
.note-editor .note-prosemirror ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 9px; }
.note-editor .note-prosemirror ul[data-type="taskList"] li > label { flex-shrink: 0; display: flex; margin-top: 3.5px; user-select: none; cursor: pointer; }
.note-editor .note-prosemirror ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
.note-editor .note-prosemirror ul[data-type="taskList"] li > label input[type="checkbox"] {
  appearance: none;
  -webkit-appearance: none;
  width: 15px;
  height: 15px;
  margin: 0;
  border: 1.5px solid #9a9a9a;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
  position: relative;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.note-editor .note-prosemirror ul[data-type="taskList"] li > label input[type="checkbox"]:hover {
  border-color: #d4d4d4;
}
.note-editor .note-prosemirror ul[data-type="taskList"] li > label input[type="checkbox"]:checked {
  background-color: #3a3a3a;
  border-color: #d4d4d4;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 8.5l3.5 3.5L13 4.5'/%3E%3C/svg%3E");
  background-size: 11px 11px;
  background-position: center;
  background-repeat: no-repeat;
}
.note-editor .note-prosemirror .is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; height: 0; pointer-events: none; color: #7a7a7a; }
.note-editor ::selection { background: rgba(103, 103, 103, 0.35); }
`;