"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold, Code, Heading1, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Redo2, Strikethrough, Underline, Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function RichEditor({ initial, onChange }: { initial: string; onChange: (html: string) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true } }),
      Placeholder.configure({ placeholder: "Start writing…" }),
    ],
    content: initial,
    editorProps: { attributes: { class: "tiptap px-4 py-3 text-sm", "aria-label": "Note content" } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  if (!editor) return <div className="h-80 animate-pulse rounded-lg bg-muted" />;

  const btn = (active: boolean, onClick: () => void, Icon: typeof Bold, label: string) => (
    <button
      type="button" key={label} title={label} aria-label={label} aria-pressed={active} onClick={onClick}
      className={cn("rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground", active && "bg-accent text-accent-foreground")}
    >
      <Icon className="size-4" />
    </button>
  );
  const c = () => editor.chain().focus();

  function setLink() {
    const prev = editor!.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") { c().extendMarkRange("link").unsetLink().run(); return; }
    if (!/^(https?:|mailto:)/i.test(url)) { window.alert("Only http(s) and mailto links are allowed."); return; }
    c().extendMarkRange("link").setLink({ href: url }).run();
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 px-2 py-1.5">
        {btn(editor.isActive("bold"), () => c().toggleBold().run(), Bold, "Bold")}
        {btn(editor.isActive("italic"), () => c().toggleItalic().run(), Italic, "Italic")}
        {btn(editor.isActive("underline"), () => c().toggleUnderline().run(), Underline, "Underline")}
        {btn(editor.isActive("strike"), () => c().toggleStrike().run(), Strikethrough, "Strikethrough")}
        <span className="mx-1 h-5 w-px bg-border" />
        {btn(editor.isActive("heading", { level: 1 }), () => c().toggleHeading({ level: 1 }).run(), Heading1, "Heading 1")}
        {btn(editor.isActive("heading", { level: 2 }), () => c().toggleHeading({ level: 2 }).run(), Heading2, "Heading 2")}
        {btn(editor.isActive("heading", { level: 3 }), () => c().toggleHeading({ level: 3 }).run(), Heading3, "Heading 3")}
        <span className="mx-1 h-5 w-px bg-border" />
        {btn(editor.isActive("bulletList"), () => c().toggleBulletList().run(), List, "Bulleted list")}
        {btn(editor.isActive("orderedList"), () => c().toggleOrderedList().run(), ListOrdered, "Numbered list")}
        {btn(editor.isActive("blockquote"), () => c().toggleBlockquote().run(), Quote, "Quote")}
        {btn(editor.isActive("code"), () => c().toggleCode().run(), Code, "Inline code")}
        {btn(editor.isActive("link"), setLink, Link2, "Link")}
        <span className="mx-1 h-5 w-px bg-border" />
        {btn(false, () => c().undo().run(), Undo2, "Undo")}
        {btn(false, () => c().redo().run(), Redo2, "Redo")}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
