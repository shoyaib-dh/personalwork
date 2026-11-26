"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { emptyToNull, fail, guarded, logActivity, ok, optionalDate, optionalText, optionalUuid, zodMessage, type ActionResult } from "@/lib/action";
import { PRIORITIES, TASK_STATUSES } from "@/lib/format";

const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: optionalText,
    priority: z.enum(PRIORITIES).default("medium"),
    status: z.enum(TASK_STATUSES).default("todo"),
    category: z.preprocess(emptyToNull, z.string().trim().max(60).nullable().optional()),
    start_date: optionalDate,
    due_date: optionalDate,
    project_id: optionalUuid,
  })
  .refine((v) => !v.start_date || !v.due_date || v.start_date <= v.due_date, { message: "Deadline must be on or after the start date", path: ["due_date"] });

function stamp(status: string) {
  return { completed_at: status === "completed" ? new Date().toISOString() : null };
}

export async function saveTaskAction(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = taskSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const v = parsed.data;
    const row = {
      title: v.title, description: v.description ?? null, priority: v.priority, status: v.status, category: v.category ?? null,
      start_date: v.start_date ?? null, due_date: v.due_date ?? null, project_id: v.project_id ?? null,
    };

    if (id) {
      const { data: prev } = await db().from("tasks").select("status, completed_at").eq("id", id).eq("admin_id", admin.id).maybeSingle();
      if (!prev) return fail("Task not found.");
      const completed_at = v.status === "completed" ? (prev.completed_at ?? new Date().toISOString()) : null;
      const { error } = await db().from("tasks").update({ ...row, completed_at }).eq("id", id).eq("admin_id", admin.id);
      if (error) return fail("Could not update task.");
      await logActivity(admin.id, prev.status !== "completed" && v.status === "completed" ? "task_completed" : "task_updated", "task", id,
        prev.status !== "completed" && v.status === "completed" ? `Completed task "${v.title}"` : `Updated task "${v.title}"`);
      revalidatePath("/", "layout");
      return ok("Task updated", { id });
    }

    const { data: last } = await db().from("tasks").select("position").eq("admin_id", admin.id).eq("status", v.status)
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db().from("tasks")
      .insert({ ...row, admin_id: admin.id, position: (last?.position ?? -1) + 1, ...stamp(v.status) }).select("id").single();
    if (error || !data) return fail("Could not create task.");
    await logActivity(admin.id, "task_created", "task", data.id, `Created task "${v.title}"`);
    revalidatePath("/", "layout");
    return ok("Task created", { id: data.id });
  });
}

export async function setTaskStatusAction(id: string, status: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const s = z.enum(TASK_STATUSES).safeParse(status);
    if (!s.success) return fail("Invalid status.");
    const { data: prev } = await db().from("tasks").select("title, status, completed_at").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!prev) return fail("Task not found.");
    const completed_at = s.data === "completed" ? (prev.completed_at ?? new Date().toISOString()) : null;
    const { error } = await db().from("tasks").update({ status: s.data, completed_at }).eq("id", id).eq("admin_id", admin.id);
    if (error) return fail("Could not update task.");
    if (prev.status !== s.data) {
      await logActivity(admin.id, s.data === "completed" ? "task_completed" : "task_updated", "task", id,
        s.data === "completed" ? `Completed task "${prev.title}"` : `Moved task "${prev.title}" to ${s.data.replace("_", " ")}`);
    }
    revalidatePath("/", "layout");
    return ok(s.data === "completed" ? "Task completed" : "Task updated");
  });
}

/** Kanban: persist the order of one column (and move cards between columns). */
export async function reorderTasksAction(status: string, orderedIds: string[]): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const s = z.enum(TASK_STATUSES).safeParse(status);
    if (!s.success) return fail("Invalid status.");
    const ids = z.array(z.string().uuid()).max(500).parse(orderedIds);
    const { data: before } = await db().from("tasks").select("id, title, status, completed_at").eq("admin_id", admin.id).in("id", ids);
    await Promise.all(ids.map((id, position) => {
      const prev = before?.find((t) => t.id === id);
      const completed_at = s.data === "completed" ? (prev?.completed_at ?? new Date().toISOString()) : null;
      return db().from("tasks").update({ status: s.data, position, completed_at }).eq("id", id).eq("admin_id", admin.id);
    }));
    for (const t of before ?? []) {
      if (t.status !== s.data) {
        await logActivity(admin.id, s.data === "completed" ? "task_completed" : "task_updated", "task", t.id,
          s.data === "completed" ? `Completed task "${t.title}"` : `Moved task "${t.title}" to ${s.data.replace("_", " ")}`);
      }
    }
    revalidatePath("/", "layout");
    return ok();
  });
}

export async function deleteTaskAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("tasks").select("title").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Task not found.");
    const { error } = await db().from("tasks").delete().eq("id", id).eq("admin_id", admin.id);
    if (error) return fail("Could not delete task.");
    await logActivity(admin.id, "task_deleted", "task", id, `Deleted task "${data.title}"`);
    revalidatePath("/", "layout");
    return ok("Task deleted");
  });
}
