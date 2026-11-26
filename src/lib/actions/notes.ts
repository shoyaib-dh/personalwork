"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, optionalText, optionalUuid, zodMessage, type ActionResult } from "@/lib/action";

const COLS = "id, title, description, content, tags, is_pinned, is_favorite, is_archived, category_id, project_id, created_at, updated_at";

export type NoteRow = {
  id: string; title: string; description: string | null; content: string; tags: string[]; is_pinned: boolean; is_favorite: boolean;
  is_archived: boolean; category_id: string | null; project_id: string | null; created_at: string; updated_at: string;
};

const patchSchema = z.object({
  title: z.string().trim().max(200).optional(),
  description: optionalText,
  content: z.string().max(1_000_000).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  category_id: optionalUuid,
  project_id: optionalUuid,
  is_pinned: z.boolean().optional(),
  is_favorite: z.boolean().optional(),
  is_archived: z.boolean().optional(),
});

export async function createNoteAction(input: { category_id?: string | null; project_id?: string | null } = {}): Promise<ActionResult<NoteRow>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = patchSchema.pick({ category_id: true, project_id: true }).safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const { data, error } = await db().from("notes")
      .insert({ admin_id: admin.id, title: "Untitled note", category_id: parsed.data.category_id ?? null, project_id: parsed.data.project_id ?? null })
      .select(COLS).single();
    if (error || !data) return fail("Could not create note.");
    await logActivity(admin.id, "note_created", "note", data.id, "Created a new note");
    revalidatePath("/dashboard");
    return ok("Note created", data as NoteRow);
  });
}

/** Used for autosave; intentionally does not write an activity log entry per keystroke. */
export async function updateNoteAction(id: string, patch: unknown): Promise<ActionResult<{ updated_at: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = patchSchema.safeParse(patch);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const update = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
    if ("title" in update && !(update.title as string)) update.title = "Untitled note";
    if (!Object.keys(update).length) return ok();
    const { data, error } = await db().from("notes").update(update).eq("id", id).eq("admin_id", admin.id).select("updated_at").maybeSingle();
    if (error || !data) return fail("Could not save note.");
    return ok(undefined, { updated_at: data.updated_at });
  });
}

export async function deleteNoteAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("notes").select("title").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Note not found.");
    await db().from("notes").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "note_deleted", "note", id, `Deleted note "${data.title}"`);
    revalidatePath("/dashboard");
    return ok("Note deleted");
  });
}

const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  kind: z.enum(["folder", "category"]).default("folder"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3b82f6"),
});

export type NoteCategory = { id: string; name: string; kind: "folder" | "category"; color: string };

export async function saveNoteCategoryAction(input: unknown, id?: string): Promise<ActionResult<NoteCategory>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = categorySchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const q = id
      ? db().from("note_categories").update(parsed.data).eq("id", id).eq("admin_id", admin.id)
      : db().from("note_categories").insert({ ...parsed.data, admin_id: admin.id });
    const { data, error } = await q.select("id, name, kind, color").single();
    if (error) return fail(error.code === "23505" ? `A ${parsed.data.kind} with that name already exists.` : "Could not save.");
    return ok(id ? "Updated" : `${parsed.data.kind === "folder" ? "Folder" : "Category"} created`, data as NoteCategory);
  });
}

export async function deleteNoteCategoryAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    await db().from("note_categories").delete().eq("id", id).eq("admin_id", admin.id);
    return ok("Deleted. Notes were kept.");
  });
}
