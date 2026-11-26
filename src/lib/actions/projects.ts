"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, optionalDate, optionalText, zodMessage, type ActionResult } from "@/lib/action";
import { PRIORITIES, PROJECT_STATUSES } from "@/lib/format";

const projectSchema = z
  .object({
    name: z.string().trim().min(1, "Project name is required").max(150),
    description: optionalText,
    status: z.enum(PROJECT_STATUSES).default("planning"),
    priority: z.enum(PRIORITIES).default("medium"),
    progress: z.coerce.number().int().min(0).max(100).default(0),
    budget: z.coerce.number().min(0, "Budget cannot be negative").max(999_999_999_999).default(0),
    start_date: optionalDate,
    deadline: optionalDate,
  })
  .refine((v) => !v.start_date || !v.deadline || v.start_date <= v.deadline, { message: "Deadline must be on or after the start date", path: ["deadline"] });

export async function saveProjectAction(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const v = parsed.data;
    const row = {
      name: v.name, description: v.description ?? null, status: v.status, priority: v.priority,
      progress: v.status === "completed" ? 100 : v.progress, budget: v.budget, start_date: v.start_date ?? null, deadline: v.deadline ?? null,
    };
    if (id) {
      const { error } = await db().from("projects").update(row).eq("id", id).eq("admin_id", admin.id);
      if (error) return fail("Could not update project.");
      await logActivity(admin.id, "project_updated", "project", id, `Updated project "${v.name}"`);
      revalidatePath("/", "layout");
      return ok("Project updated", { id });
    }
    const { data, error } = await db().from("projects").insert({ ...row, admin_id: admin.id }).select("id").single();
    if (error || !data) return fail("Could not create project.");
    await logActivity(admin.id, "project_created", "project", data.id, `Created project "${v.name}"`);
    revalidatePath("/", "layout");
    return ok("Project created", { id: data.id });
  });
}

export async function syncProjectProgressAction(id: string): Promise<ActionResult<{ progress: number }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data: project } = await db().from("projects").select("name").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!project) return fail("Project not found.");
    const { data: tasks } = await db().from("tasks").select("status").eq("project_id", id).eq("admin_id", admin.id);
    if (!tasks?.length) return fail("This project has no tasks to calculate progress from.");
    const progress = Math.round((tasks.filter((t) => t.status === "completed").length / tasks.length) * 100);
    await db().from("projects").update({ progress }).eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "project_updated", "project", id, `Updated progress of "${project.name}" to ${progress}%`);
    revalidatePath("/", "layout");
    return ok(`Progress set to ${progress}%`, { progress });
  });
}

export async function deleteProjectAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("projects").select("name").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Project not found.");
    const { error } = await db().from("projects").delete().eq("id", id).eq("admin_id", admin.id);
    if (error) return fail("Could not delete project.");
    await logActivity(admin.id, "project_deleted", "project", id, `Deleted project "${data.name}"`);
    revalidatePath("/", "layout");
    return ok("Project deleted. Its tasks and notes were kept.");
  });
}
