"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, File as FileIcon, FileImage, FileSpreadsheet, FileText, Folder, FolderOpen, Loader2, Pencil, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { deleteFileAction, getFileUrlAction, updateFileAction, uploadFilesAction, type FileRow } from "@/lib/actions/files";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";
import { formatBytes } from "@/components/attachments";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Opt = { id: string; name?: string; title?: string };

function iconFor(f: FileRow) {
  const m = f.mime_type ?? "";
  if (m.startsWith("image/")) return <FileImage className="size-5 text-sky-500" />;
  if (m.includes("sheet") || m.includes("excel") || m.includes("csv")) return <FileSpreadsheet className="size-5 text-emerald-500" />;
  if (m.includes("pdf") || m.includes("word") || m.startsWith("text/")) return <FileText className="size-5 text-blue" />;
  return <FileIcon className="size-5 text-muted-foreground" />;
}

export function FilesClient({ files, projects, tasks }: { files: FileRow[]; projects: Opt[]; tasks: Opt[] }) {
  const router = useRouter();
  const { run } = useRun();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [upload, setUpload] = useState(false);
  const [editing, setEditing] = useState<FileRow | null>(null);

  const folders = useMemo(() => {
    const m = new Map<string, number>();
    files.forEach((f) => m.set(f.folder, (m.get(f.folder) ?? 0) + 1));
    return Array.from(m, ([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name));
  }, [files]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return files.filter((f) => (!folder || f.folder === folder) && (!needle || `${f.name} ${f.description ?? ""} ${f.folder}`.toLowerCase().includes(needle)));
  }, [files, q, folder]);

  const projName = (id: string | null) => projects.find((p) => p.id === id)?.name;
  const taskName = (id: string | null) => tasks.find((t) => t.id === id)?.title;

  async function download(id: string) {
    const r = await getFileUrlAction(id);
    if (r.ok && r.data) window.open(r.data.url, "_blank", "noopener");
    else if (!r.ok) toast.error(r.error);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="space-y-3">
        <Button className="w-full" onClick={() => setUpload(true)}><Upload /> Upload files</Button>
        <nav className="space-y-0.5" aria-label="Folders">
          <button onClick={() => setFolder(null)} className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted", folder === null && "bg-accent font-medium text-accent-foreground")}>
            <FolderOpen className="size-4" /> All files <span className="ml-auto text-xs text-muted-foreground">{files.length}</span>
          </button>
          {folders.map((f) => (
            <button key={f.name} onClick={() => setFolder(f.name)} className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted", folder === f.name && "bg-accent font-medium text-accent-foreground")}>
              <Folder className="size-4" /><span className="truncate">{f.name}</span><span className="ml-auto text-xs text-muted-foreground">{f.n}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="min-w-0 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search files…" className="pl-9" aria-label="Search files" />
        </div>
        {list.length === 0 ? (
          <EmptyState icon={<FolderOpen />} title={files.length === 0 ? "No files yet" : "No files found"} description={files.length === 0 ? "Upload documents to keep them safe and organized (max 20 MB each)." : "Try a different search or folder."}
            action={files.length === 0 ? <Button onClick={() => setUpload(true)}><Upload /> Upload files</Button> : undefined} />
        ) : (
          <Card className="divide-y overflow-hidden p-0">
            {list.map((f) => (
              <div key={f.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">{iconFor(f)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{formatBytes(f.size_bytes)} · {formatDate(f.created_at)}{f.description ? ` · ${f.description}` : ""}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge variant="secondary"><Folder className="size-3" />{f.folder}</Badge>
                    {projName(f.project_id) && <Badge variant="info">Project: {projName(f.project_id)}</Badge>}
                    {taskName(f.task_id) && <Badge variant="outline">Task: {taskName(f.task_id)}</Badge>}
                  </div>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Download" onClick={() => void download(f.id)}><Download /></Button>
                <Button variant="ghost" size="icon-sm" aria-label="Edit details" onClick={() => setEditing(f)}><Pencil /></Button>
                <ConfirmDialog title="Delete file?" description={`"${f.name}" will be permanently deleted.`} onConfirm={() => run(() => deleteFileAction(f.id))}
                  trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete"><Trash2 className="text-destructive" /></Button>} />
              </div>
            ))}
          </Card>
        )}
      </section>

      <UploadDialog open={upload} onClose={() => setUpload(false)} folders={folders.map((f) => f.name)} projects={projects} tasks={tasks} defaultFolder={folder ?? ""} onDone={() => router.refresh()} />
      <EditDialog key={editing?.id ?? "none"} file={editing} onClose={() => setEditing(null)} folders={folders.map((f) => f.name)} projects={projects} tasks={tasks} />
    </div>
  );
}

function Links({ projects, tasks, project, task, setProject, setTask }: { projects: Opt[]; tasks: Opt[]; project: string; task: string; setProject: (v: string) => void; setTask: (v: string) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Project" htmlFor="fl-proj"><Select id="fl-proj" value={project} onChange={(e) => setProject(e.target.value)}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Task" htmlFor="fl-task"><Select id="fl-task" value={task} onChange={(e) => setTask(e.target.value)}><option value="">None</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field>
    </div>
  );
}

function UploadDialog({ open, onClose, folders, projects, tasks, defaultFolder, onDone }: { open: boolean; onClose: () => void; folders: string[]; projects: Opt[]; tasks: Opt[]; defaultFolder: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [project, setProject] = useState("");
  const [task, setTask] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("project_id", project);
    fd.set("task_id", task);
    setBusy(true);
    const r = await uploadFilesAction(fd);
    setBusy(false);
    if (r.ok) { toast.success(r.message ?? "Uploaded"); onDone(); onClose(); } else toast.error(r.error);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Upload files</DialogTitle><DialogDescription>Files are stored privately. Maximum 20 MB each.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Input type="file" name="files" multiple required aria-label="Files" />
          <Field label="Folder" htmlFor="up-folder"><Input id="up-folder" name="folder" list="file-folders" defaultValue={defaultFolder || "General"} maxLength={80} required /><datalist id="file-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist></Field>
          <Field label="Description" htmlFor="up-desc"><Textarea id="up-desc" name="description" rows={2} /></Field>
          <Links projects={projects} tasks={tasks} project={project} task={task} setProject={setProject} setTask={setTask} />
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Upload</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ file, onClose, folders, projects, tasks }: { file: FileRow | null; onClose: () => void; folders: string[]; projects: Opt[]; tasks: Opt[] }) {
  const { run, pending } = useRun();
  const [folder, setFolder] = useState(file?.folder ?? "General");
  const [description, setDescription] = useState(file?.description ?? "");
  const [project, setProject] = useState(file?.project_id ?? "");
  const [task, setTask] = useState(file?.task_id ?? "");
  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>File details</DialogTitle><DialogDescription className="truncate">{file?.name}</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!file) return; run(() => updateFileAction(file.id, { folder, description, project_id: project || null, task_id: task || null }), { onDone: onClose }); }}>
          <Field label="Folder" htmlFor="ed-folder"><Input id="ed-folder" list="file-folders-2" value={folder} onChange={(e) => setFolder(e.target.value)} required maxLength={80} /><datalist id="file-folders-2">{folders.map((f) => <option key={f} value={f} />)}</datalist></Field>
          <Field label="Description" htmlFor="ed-desc"><Textarea id="ed-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></Field>
          <Links projects={projects} tasks={tasks} project={project} task={task} setProject={setProject} setTask={setTask} />
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
