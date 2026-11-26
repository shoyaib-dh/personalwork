"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { guarded, ok, type ActionResult } from "@/lib/action";

export async function markNotificationsReadAction(id?: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    let q = db().from("notifications").update({ is_read: true }).eq("admin_id", admin.id).eq("is_read", false);
    if (id) q = q.eq("id", id);
    await q;
    revalidatePath("/", "layout");
    return ok();
  });
}

export async function clearNotificationsAction(): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    await db().from("notifications").delete().eq("admin_id", admin.id);
    revalidatePath("/", "layout");
    return ok("Notifications cleared");
  });
}
