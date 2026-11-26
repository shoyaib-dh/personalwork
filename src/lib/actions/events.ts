"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { emptyToNull, fail, guarded, logActivity, ok, optionalText, optionalUuid, zodMessage, type ActionResult } from "@/lib/action";

const eventSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: optionalText,
    start_at: z.iso.datetime({ offset: true, message: "Invalid start time" }),
    end_at: z.iso.datetime({ offset: true, message: "Invalid end time" }),
    all_day: z.boolean().default(false),
    reminder_minutes: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(0).max(60 * 24 * 14).nullable()),
    color: z.preprocess(emptyToNull, z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3b82f6")),
    project_id: optionalUuid,
  })
  .refine((v) => new Date(v.end_at) >= new Date(v.start_at), { message: "End time must be after the start time", path: ["end_at"] });

export async function saveEventAction(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = eventSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const v = parsed.data;
    const row = {
      title: v.title, description: v.description ?? null, start_at: v.start_at, end_at: v.end_at, all_day: v.all_day,
      reminder_minutes: v.reminder_minutes, color: v.color, project_id: v.project_id ?? null,
    };
    if (id) {
      const { error } = await db().from("calendar_events").update(row).eq("id", id).eq("admin_id", admin.id);
      if (error) return fail("Could not update event.");
      await logActivity(admin.id, "event_updated", "event", id, `Updated activity "${v.title}"`);
      revalidatePath("/", "layout");
      return ok("Activity updated", { id });
    }
    const { data, error } = await db().from("calendar_events").insert({ ...row, admin_id: admin.id }).select("id").single();
    if (error || !data) return fail("Could not create event.");
    await logActivity(admin.id, "event_created", "event", data.id, `Scheduled activity "${v.title}"`);
    revalidatePath("/", "layout");
    return ok("Activity scheduled", { id: data.id });
  });
}

export async function toggleEventAction(id: string, completed: boolean): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("calendar_events").update({ is_completed: completed }).eq("id", id).eq("admin_id", admin.id).select("title").maybeSingle();
    if (!data) return fail("Event not found.");
    if (completed) await logActivity(admin.id, "event_completed", "event", id, `Completed activity "${data.title}"`);
    revalidatePath("/", "layout");
    return ok(completed ? "Marked as done" : "Marked as not done");
  });
}

export async function deleteEventAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("calendar_events").select("title").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Event not found.");
    await db().from("calendar_events").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "event_deleted", "event", id, `Deleted activity "${data.title}"`);
    revalidatePath("/", "layout");
    return ok("Activity deleted");
  });
}
