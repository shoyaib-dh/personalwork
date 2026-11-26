"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, STORAGE_BUCKET } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, optionalText, optionalUuid, zodMessage, type ActionResult } from "@/lib/action";

const MAX_BYTES = 20 * 1024 * 1024;

const uploadSchema = z.object({
  folder: z.string().trim().min(1).max(80).default("General"),
  description: optionalText,
  project_id: optionalUuid,
  task_id: optionalUuid,
});

function safeName(name: string) {
  return name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "_").slice(0, 120) || "file";
}

export type FileRow = {
  id: string; name: string; description: string | null; folder: string; mime_type: string | null; size_bytes: number;
  project_id: string | null; task_id: string | null; created_at: string;
};

export async function uploadFilesAction(formData: FormData): Promise<ActionResult<FileRow[]>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = uploadSchema.safeParse({
      folder: formData.get("folder") || "General",
      description: formData.get("description"),
      project_id: formData.get("project_id"),
      task_id: formData.get("task_id"),
    });
    if (!parsed.success) return fail(zodMessage(parsed.error));

    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return fail("Choose at least one file.");
    const created: FileRow[] = [];

    for (const file of files) {
      if (file.size > MAX_BYTES) return fail(`"${file.name}" is larger than 20 MB.`);
      const path = `${admin.id}/${randomUUID()}-${safeName(file.name)}`;
      const { error: upErr } = await db().storage.from(STORAGE_BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), {
        contentType: file.type || "application/octet-stream", upsert: false,
      });
      if (upErr) return fail(`Upload failed: ${upErr.message}`);
      const { data, error } = await db().from("files").insert({
        admin_id: admin.id, name: file.name, description: parsed.data.description ?? null, folder: parsed.data.folder,
        storage_path: path, mime_type: file.type || null, size_bytes: file.size,
        project_id: parsed.data.project_id ?? null, task_id: parsed.data.task_id ?? null,
      }).select("id, name, description, folder, mime_type, size_bytes, project_id, task_id, created_at").single();
      if (error || !data) {
        await db().storage.from(STORAGE_BUCKET).remove([path]);
        return fail("Could not save file details.");
      }
      created.push(data as FileRow);
      await logActivity(admin.id, "file_uploaded", "file", data.id, `Uploaded file "${file.name}"`);
    }
    revalidatePath("/files");
    return ok(`${created.length} file${created.length > 1 ? "s" : ""} uploaded`, created);
  });
}

export async function getFileUrlAction(id: string): Promise<ActionResult<{ url: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("files").select("storage_path, name").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("File not found.");
    const { data: signed, error } = await db().storage.from(STORAGE_BUCKET).createSignedUrl(data.storage_path, 120, { download: data.name });
    if (error || !signed) return fail("Could not create download link.");
    return ok(undefined, { url: signed.signedUrl });
  });
}

export async function deleteFileAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("files").select("storage_path, name").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("File not found.");
    await db().storage.from(STORAGE_BUCKET).remove([data.storage_path]);
    await db().from("files").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "file_deleted", "file", id, `Deleted file "${data.name}"`);
    revalidatePath("/files");
    return ok("File deleted");
  });
}

export async function updateFileAction(id: string, input: { description?: string; folder?: string; project_id?: string | null; task_id?: string | null }): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = uploadSchema.partial().safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const { error } = await db().from("files").update(parsed.data).eq("id", id).eq("admin_id", admin.id);
    if (error) return fail("Could not update file.");
    revalidatePath("/files");
    return ok("File updated");
  });
}

export async function listAttachmentsAction(filter: { task_id?: string; project_id?: string }): Promise<ActionResult<FileRow[]>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    let q = db().from("files").select("id, name, description, folder, mime_type, size_bytes, project_id, task_id, created_at")
      .eq("admin_id", admin.id).order("created_at", { ascending: false });
    if (filter.task_id) q = q.eq("task_id", filter.task_id);
    if (filter.project_id) q = q.eq("project_id", filter.project_id);
    const { data } = await q;
    return ok(undefined, (data ?? []) as FileRow[]);
  });
}
