"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { deleteFileAction, getFileUrlAction, listAttachmentsAction, uploadFilesAction, type FileRow } from "@/lib/actions/files";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function Attachments({ taskId, projectId, folder = "Attachments" }: { taskId?: string; projectId?: string; folder?: string }) {
  const [files, setFiles] = useState<FileRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await listAttachmentsAction({ task_id: taskId, project_id: projectId });
    setFiles(r.ok ? r.data ?? [] : []);
  }, [taskId, projectId]);
  useEffect(() => { void load(); }, [load]);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const fd = new FormData();
    Array.from(list).forEach((f) => fd.append("files", f));
    fd.set("folder", folder);
    if (taskId) fd.set("task_id", taskId);
    if (projectId) fd.set("project_id", projectId);
    const r = await uploadFilesAction(fd);
    setBusy(false);
    if (input.current) input.current.value = "";
    if (r.ok) { toast.success(r.message ?? "Uploaded"); void load(); } else toast.error(r.error);
  }

  async function download(id: string) {
    const r = await getFileUrlAction(id);
    if (r.ok && r.data) window.open(r.data.url, "_blank", "noopener");
    else if (!r.ok) toast.error(r.error);
  }

  async function remove(id: string) {
    const r = await deleteFileAction(id);
    if (r.ok) { toast.success("Attachment deleted"); void load(); } else toast.error(r.error);
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-medium"><Paperclip className="size-4" /> Attachments</p>
        <input ref={input} type="file" multiple hidden onChange={(e) => void upload(e.target.files)} />
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} Add file
        </Button>
      </div>
      {files === null ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : files.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">No attachments yet (max 20 MB each)</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-3 py-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
              <span className="text-xs text-muted-foreground">{formatBytes(f.size_bytes)}</span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Download" onClick={() => void download(f.id)}><Download /></Button>
              <ConfirmDialog
                title="Delete attachment?" description={`"${f.name}" will be permanently deleted.`}
                onConfirm={() => remove(f.id)}
                trigger={<Button type="button" variant="ghost" size="icon-sm" aria-label="Delete"><Trash2 className="text-destructive" /></Button>}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
