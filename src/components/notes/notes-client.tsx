"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive, ArchiveRestore, ArrowLeft, Check, FileText, Folder, Loader2, Plus, Pin, PinOff, Search, Star, StickyNote, Tag, Tags, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createNoteAction, deleteNoteAction, deleteNoteCategoryAction, saveNoteCategoryAction, updateNoteAction,
  type NoteCategory, type NoteRow,
} from "@/lib/actions/notes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";
import { RichEditor } from "./rich-editor";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Project = { id: string; name: string };
type Scope = { type: "all" | "favorites" | "archived" | "category" | "tag"; value?: string };

const stripHtml = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const COLORS = ["#3b82f6", "#0ea5e9", "#22c55e", "#f59e0b", "#a855f7", "#ef4444", "#14b8a6", "#64748b"];

export function NotesClient({ initialNotes, initialCategories, projects }: { initialNotes: NoteRow[]; initialCategories: NoteCategory[]; projects: Project[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [notes, setNotes] = useState(initialNotes);
  const [cats, setCats] = useState(initialCategories);
  const [selectedId, setSelectedId] = useState<string | null>(params.get("note"));
  const [scope, setScope] = useState<Scope>({ type: "all" });
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [catDialog, setCatDialog] = useState<null | { kind: "folder" | "category" }>(null);
  const handledNew = useRef(false);

  const selected = notes.find((n) => n.id === selectedId) ?? null;
  const allTags = useMemo(() => Array.from(new Set(notes.filter((n) => !n.is_archived).flatMap((n) => n.tags))).sort(), [notes]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (scope.type === "archived") { if (!n.is_archived) return false; } else if (n.is_archived) return false;
        if (scope.type === "favorites" && !n.is_favorite) return false;
        if (scope.type === "category" && n.category_id !== scope.value) return false;
        if (scope.type === "tag" && !n.tags.includes(scope.value!)) return false;
        if (needle && !`${n.title} ${n.description ?? ""} ${stripHtml(n.content)} ${n.tags.join(" ")}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.updated_at.localeCompare(a.updated_at));
  }, [notes, scope, q]);

  const patchLocal = useCallback((id: string, patch: Partial<NoteRow>) => setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n))), []);

  const createNote = useCallback(async (extra?: { project_id?: string | null }) => {
    setCreating(true);
    const r = await createNoteAction({ category_id: scope.type === "category" ? scope.value : null, project_id: extra?.project_id ?? null });
    setCreating(false);
    if (r.ok && r.data) {
      setNotes((ns) => [r.data!, ...ns]);
      if (scope.type === "archived" || scope.type === "favorites") setScope({ type: "all" });
      setSelectedId(r.data.id);
    } else if (!r.ok) toast.error(r.error);
  }, [scope]);

  useEffect(() => {
    if (params.get("new") === "1" && !handledNew.current) {
      handledNew.current = true;
      void createNote({ project_id: params.get("project") });
      router.replace("/notes");
    }
  }, [params, router, createNote]);

  async function removeNote(id: string) {
    const r = await deleteNoteAction(id);
    if (r.ok) { setNotes((ns) => ns.filter((n) => n.id !== id)); setSelectedId(null); toast.success("Note deleted"); } else toast.error(r.error);
  }

  async function removeCategory(c: NoteCategory) {
    const r = await deleteNoteCategoryAction(c.id);
    if (r.ok) {
      setCats((cs) => cs.filter((x) => x.id !== c.id));
      setNotes((ns) => ns.map((n) => (n.category_id === c.id ? { ...n, category_id: null } : n)));
      if (scope.type === "category" && scope.value === c.id) setScope({ type: "all" });
      toast.success(r.message);
    } else toast.error(r.error);
  }

  const count = (fn: (n: NoteRow) => boolean) => notes.filter(fn).length;
  const navBtn = (active: boolean, onClick: () => void, icon: React.ReactNode, text: string, n?: number, color?: string) => (
    <button key={text} onClick={onClick} className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-muted", active && "bg-accent font-medium text-accent-foreground")}>
      <span className="shrink-0 [&_svg]:size-4" style={color ? { color } : undefined}>{icon}</span>
      <span className="truncate">{text}</span>
      {n !== undefined && <span className="ml-auto text-xs text-muted-foreground">{n}</span>}
    </button>
  );

  const folders = cats.filter((c) => c.kind === "folder");
  const categories = cats.filter((c) => c.kind === "category");

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_320px_minmax(0,1fr)]">
      {/* Library */}
      <aside className={cn("space-y-4", selected && "hidden lg:block")}>
        <Button className="w-full" onClick={() => void createNote()} disabled={creating}>
          {creating ? <Loader2 className="animate-spin" /> : <Plus />} New note
        </Button>
        <div className="space-y-0.5">
          {navBtn(scope.type === "all", () => setScope({ type: "all" }), <StickyNote />, "All notes", count((n) => !n.is_archived))}
          {navBtn(scope.type === "favorites", () => setScope({ type: "favorites" }), <Star />, "Favorites", count((n) => n.is_favorite && !n.is_archived))}
          {navBtn(scope.type === "archived", () => setScope({ type: "archived" }), <Archive />, "Archive", count((n) => n.is_archived))}
        </div>
        {([["Folders", folders, "folder"], ["Categories", categories, "category"]] as const).map(([title, list, kind]) => (
          <div key={kind}>
            <div className="mb-1 flex items-center justify-between px-2.5">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</span>
              <button className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Add ${kind}`} onClick={() => setCatDialog({ kind })}><Plus className="size-4" /></button>
            </div>
            <div className="space-y-0.5">
              {list.length === 0 && <p className="px-2.5 py-1 text-xs text-muted-foreground">None yet</p>}
              {list.map((c) => (
                <div key={c.id} className="group relative">
                  {navBtn(scope.type === "category" && scope.value === c.id, () => setScope({ type: "category", value: c.id }),
                    kind === "folder" ? <Folder /> : <Tag />, c.name, count((n) => n.category_id === c.id && !n.is_archived), c.color)}
                  <ConfirmDialog title={`Delete ${kind}?`} description={`"${c.name}" will be removed. Its notes are kept.`} onConfirm={() => removeCategory(c)}
                    trigger={<button aria-label={`Delete ${c.name}`} className="absolute top-1.5 right-7 hidden rounded p-0.5 text-muted-foreground hover:text-destructive group-hover:block"><X className="size-3.5" /></button>} />
                </div>
              ))}
            </div>
          </div>
        ))}
        {allTags.length > 0 && (
          <div>
            <p className="mb-1 flex items-center gap-1.5 px-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"><Tags className="size-3.5" /> Tags</p>
            <div className="flex flex-wrap gap-1.5 px-1.5">
              {allTags.map((t) => (
                <button key={t} onClick={() => setScope({ type: "tag", value: t })}>
                  <Badge variant={scope.type === "tag" && scope.value === t ? "default" : "secondary"}>#{t}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Note list */}
      <section className={cn("flex min-h-0 flex-col gap-3", selected && "hidden lg:flex")}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" className="pl-9" aria-label="Search notes" />
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={<FileText />} title={notes.length === 0 ? "No notes yet" : "No notes found"} className="py-10"
            description={notes.length === 0 ? "Capture ideas, meeting notes and anything else you need to remember." : "Try a different search or folder."} />
        ) : (
          <ul className="space-y-2 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto lg:pr-1">
            {visible.map((n) => (
              <li key={n.id}>
                <button onClick={() => setSelectedId(n.id)}
                  className={cn("w-full rounded-xl border bg-card p-3.5 text-left transition hover:border-blue/40 hover:shadow-xs", n.id === selectedId && "border-blue ring-1 ring-blue/30")}>
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold">{n.title}</p>
                    {n.is_pinned && <Pin className="mt-0.5 size-3.5 shrink-0 text-blue" />}
                    {n.is_favorite && <Star className="mt-0.5 size-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.description || stripHtml(n.content) || "No content"}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {n.tags.slice(0, 3).map((t) => <Badge key={t} variant="secondary">#{t}</Badge>)}
                    <span className="ml-auto text-[11px] text-muted-foreground">{formatDate(n.updated_at)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Editor */}
      <section className={cn("min-w-0", !selected && "hidden lg:block")}>
        {selected ? (
          <NoteEditor key={selected.id} note={selected} cats={cats} projects={projects} onPatch={patchLocal} onDelete={removeNote} onBack={() => setSelectedId(null)} />
        ) : (
          <EmptyState icon={<StickyNote />} title="Select a note" description="Choose a note from the list or create a new one." className="h-full min-h-80" />
        )}
      </section>

      <CategoryDialog state={catDialog} onClose={() => setCatDialog(null)} onCreated={(c) => setCats((cs) => [...cs, c].sort((a, b) => a.name.localeCompare(b.name)))} />
    </div>
  );
}

function NoteEditor({ note, cats, projects, onPatch, onDelete, onBack }: {
  note: NoteRow; cats: NoteCategory[]; projects: Project[];
  onPatch: (id: string, p: Partial<NoteRow>) => void; onDelete: (id: string) => void; onBack: () => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [description, setDescription] = useState(note.description ?? "");
  const [tags, setTags] = useState(note.tags);
  const [tagInput, setTagInput] = useState("");
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const pending = useRef<Record<string, unknown>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setStatus("saving");
    const r = await updateNoteAction(note.id, patch);
    if (r.ok) { setStatus("saved"); if (r.data) onPatch(note.id, { updated_at: r.data.updated_at }); }
    else { setStatus("error"); pending.current = { ...patch, ...pending.current }; toast.error(r.error); }
  }, [note.id, onPatch]);

  const save = useCallback((patch: Record<string, unknown>, delay = 800) => {
    pending.current = { ...pending.current, ...patch };
    onPatch(note.id, patch as Partial<NoteRow>);
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), delay);
  }, [flush, note.id, onPatch]);

  // Flush on unmount (switching notes) and when leaving the page.
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("beforeunload", onHide);
    return () => { window.removeEventListener("beforeunload", onHide); void flush(); };
  }, [flush]);

  function addTag() {
    const t = tagInput.trim().replace(/^#/, "").toLowerCase().slice(0, 30);
    setTagInput("");
    if (!t || tags.includes(t) || tags.length >= 20) return;
    const next = [...tags, t];
    setTags(next);
    save({ tags: next }, 200);
  }

  const toggle = (key: "is_pinned" | "is_favorite" | "is_archived") => {
    save({ [key]: !note[key] }, 0);
    if (key === "is_archived") toast.success(note.is_archived ? "Note restored" : "Note archived");
  };

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => { void flush(); onBack(); }}><ArrowLeft /> Back</Button>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {status === "saving" ? <><Loader2 className="size-3.5 animate-spin" /> Saving…</> : status === "saved" ? <><Check className="size-3.5 text-emerald-500" /> Saved</> : <span className="text-destructive">Not saved</span>}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <Button variant="ghost" size="icon-sm" onClick={() => toggle("is_pinned")} aria-label={note.is_pinned ? "Unpin" : "Pin"} title={note.is_pinned ? "Unpin" : "Pin"}>{note.is_pinned ? <PinOff /> : <Pin />}</Button>
          <Button variant="ghost" size="icon-sm" onClick={() => toggle("is_favorite")} aria-label="Favorite" title="Favorite"><Star className={cn(note.is_favorite && "fill-amber-400 text-amber-400")} /></Button>
          <Button variant="ghost" size="icon-sm" onClick={() => toggle("is_archived")} aria-label={note.is_archived ? "Restore" : "Archive"} title={note.is_archived ? "Restore" : "Archive"}>{note.is_archived ? <ArchiveRestore /> : <Archive />}</Button>
          <ConfirmDialog title="Delete note?" description={`"${note.title}" will be permanently deleted.`} onConfirm={() => onDelete(note.id)}
            trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete note"><Trash2 className="text-destructive" /></Button>} />
        </div>
      </div>

      <input value={title} onChange={(e) => { setTitle(e.target.value); save({ title: e.target.value }); }} placeholder="Note title" aria-label="Note title" maxLength={200}
        className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground" />
      <input value={description} onChange={(e) => { setDescription(e.target.value); save({ description: e.target.value }); }} placeholder="Short description (optional)" aria-label="Description" maxLength={500}
        className="w-full bg-transparent text-sm text-muted-foreground outline-none placeholder:text-muted-foreground/70" />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Folder / category" htmlFor="n-cat">
          <Select id="n-cat" value={note.category_id ?? ""} onChange={(e) => save({ category_id: e.target.value || null }, 0)}>
            <option value="">None</option>
            {(["folder", "category"] as const).map((k) => (
              <optgroup key={k} label={k === "folder" ? "Folders" : "Categories"}>
                {cats.filter((c) => c.kind === k).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Project" htmlFor="n-proj">
          <Select id="n-proj" value={note.project_id ?? ""} onChange={(e) => save({ project_id: e.target.value || null }, 0)}>
            <option value="">No project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <Badge key={t} variant="secondary" className="gap-1">#{t}
            <button aria-label={`Remove tag ${t}`} onClick={() => { const next = tags.filter((x) => x !== t); setTags(next); save({ tags: next }, 200); }}><X className="size-3" /></button>
          </Badge>
        ))}
        <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="Add tag…" aria-label="Add tag"
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }} onBlur={addTag}
          className="min-w-24 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
      </div>

      <RichEditor initial={note.content} onChange={(html) => save({ content: html })} />
    </div>
  );
}

function CategoryDialog({ state, onClose, onCreated }: { state: null | { kind: "folder" | "category" }; onClose: () => void; onCreated: (c: NoteCategory) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!state) return;
    setBusy(true);
    const r = await saveNoteCategoryAction({ name, kind: state.kind, color });
    setBusy(false);
    if (r.ok && r.data) { onCreated(r.data); toast.success(r.message); setName(""); onClose(); } else if (!r.ok) toast.error(r.error);
  }

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New {state?.kind}</DialogTitle>
          <DialogDescription>Use {state?.kind === "folder" ? "folders" : "categories"} to organize your notes.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Name" htmlFor="c-name"><Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus /></Field>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} aria-label={`Colour ${c}`} onClick={() => setColor(c)}
                className={cn("size-7 rounded-full border-2", color === c ? "scale-110 border-foreground" : "border-transparent")} style={{ background: c }} />
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
