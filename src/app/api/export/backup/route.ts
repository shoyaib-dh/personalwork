import { getAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { logActivity } from "@/lib/action";

export const dynamic = "force-dynamic";

const TABLES = ["projects", "tasks", "note_categories", "notes", "calendar_events", "data_categories", "custom_fields", "custom_records", "transactions", "files", "activity_logs", "notifications"] as const;

/** Full JSON backup of the admin's data (never includes the password hash). File contents live in Storage and are not included. */
export async function GET() {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const out: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    app: "POMS",
    admin: { username: admin.username, display_name: admin.display_name, preferences: admin.preferences },
  };
  for (const t of TABLES) {
    const { data, error } = await db().from(t).select("*").eq("admin_id", admin.id).limit(100000);
    if (error) return new Response(`Backup failed on ${t}`, { status: 500 });
    out[t] = data ?? [];
  }
  await logActivity(admin.id, "backup_exported", "system", null, "Exported a full data backup");
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="poms-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
