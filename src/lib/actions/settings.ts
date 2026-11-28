"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, STORAGE_BUCKET } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, zodMessage, type ActionResult } from "@/lib/action";

export const CURRENCIES = ["BDT", "USD", "EUR", "GBP", "INR"] as const;
export const DATE_FORMATS = ["dd MMM yyyy", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"] as const;

export async function updateProfileAction(input: { display_name: string }): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = z.object({ display_name: z.string().trim().min(1, "Display name is required").max(60) }).safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const { error } = await db().from("admin_users").update({ display_name: parsed.data.display_name }).eq("id", admin.id);
    if (error) return fail("Could not update profile.");
    await logActivity(admin.id, "profile_updated", "system", null, "Updated profile");
    revalidatePath("/", "layout");
    return ok("Profile updated");
  });
}

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export async function uploadAvatarAction(formData: FormData): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const file = formData.get("avatar");
    if (!(file instanceof File) || file.size === 0) return fail("Choose an image.");
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return fail("Use a PNG, JPG or WebP image.");
    if (file.size > 2 * 1024 * 1024) return fail("Image must be smaller than 2 MB.");

    const path = `${admin.id}/avatar-${randomUUID()}.${ext}`;
    const { error } = await db().storage.from(STORAGE_BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
    if (error) return fail(`Upload failed: ${error.message}`);
    if (admin.avatar_path) await db().storage.from(STORAGE_BUCKET).remove([admin.avatar_path]);
    await db().from("admin_users").update({ avatar_path: path }).eq("id", admin.id);
    revalidatePath("/", "layout");
    return ok("Profile photo updated");
  });
}

export async function removeAvatarAction(): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    if (admin.avatar_path) await db().storage.from(STORAGE_BUCKET).remove([admin.avatar_path]);
    await db().from("admin_users").update({ avatar_path: null }).eq("id", admin.id);
    revalidatePath("/", "layout");
    return ok("Profile photo removed");
  });
}

const prefsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  currency: z.enum(CURRENCIES),
  date_format: z.enum(DATE_FORMATS),
  notifications: z.object({ reminders: z.boolean(), deadlines: z.boolean() }),
});

export async function updatePreferencesAction(input: unknown): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = prefsSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const { error } = await db().from("admin_users").update({ preferences: parsed.data }).eq("id", admin.id);
    if (error) return fail("Could not save preferences.");
    revalidatePath("/", "layout");
    return ok("Preferences saved");
  });
}
