import "server-only";
import { addDays, subHours } from "date-fns";
import { addDaysStr, todayInTz } from "@/lib/time";
import { formatDate, formatDateTime } from "@/lib/format";
import { db } from "@/lib/supabase";
import type { Admin } from "@/lib/auth/guard";

export type NotificationItem = {
  id: string; title: string; message: string | null; type: string; link: string | null; is_read: boolean; created_at: string;
};

/** Generates reminder/deadline notifications (idempotent via dedupe_key) and returns the latest ones. */
export async function syncAndLoadNotifications(admin: Admin) {
  const now = new Date();
  const rows: Record<string, unknown>[] = [];

  if (admin.preferences.notifications.reminders) {
    const { data: events } = await db()
      .from("calendar_events")
      .select("id, title, start_at, reminder_minutes")
      .eq("admin_id", admin.id).eq("is_completed", false).not("reminder_minutes", "is", null)
      .gte("start_at", subHours(now, 1).toISOString()).lte("start_at", addDays(now, 3).toISOString());
    for (const e of events ?? []) {
      const remindAt = new Date(new Date(e.start_at).getTime() - (e.reminder_minutes ?? 0) * 60_000);
      if (remindAt <= now) {
        rows.push({
          admin_id: admin.id, type: "reminder", title: `Reminder: ${e.title}`,
          message: `Starts ${formatDateTime(e.start_at)}`, link: "/planner",
          dedupe_key: `reminder:${e.id}:${e.start_at}`,
        });
      }
    }
  }

  if (admin.preferences.notifications.deadlines) {
    const today = todayInTz(now);
    const tomorrow = addDaysStr(today, 1);
    const { data: tasks } = await db()
      .from("tasks").select("id, title, due_date")
      .eq("admin_id", admin.id).neq("status", "completed").not("due_date", "is", null).lte("due_date", tomorrow).limit(50);
    for (const t of tasks ?? []) {
      const overdue = t.due_date < today;
      rows.push({
        admin_id: admin.id, type: "deadline",
        title: overdue ? `Overdue: ${t.title}` : t.due_date === today ? `Due today: ${t.title}` : `Due tomorrow: ${t.title}`,
        message: `Deadline ${formatDate(t.due_date)}`, link: "/tasks",
        dedupe_key: `deadline:${t.id}:${t.due_date}:${overdue ? "overdue" : t.due_date === today ? "today" : "soon"}`,
      });
    }
  }

  if (rows.length) {
    await db().from("notifications").upsert(rows, { onConflict: "admin_id,dedupe_key", ignoreDuplicates: true });
  }

  const [{ data }, { count }] = await Promise.all([
    db().from("notifications").select("id, title, message, type, link, is_read, created_at")
      .eq("admin_id", admin.id).order("created_at", { ascending: false }).limit(10),
    db().from("notifications").select("id", { count: "exact", head: true }).eq("admin_id", admin.id).eq("is_read", false),
  ]);
  return { items: (data ?? []) as NotificationItem[], unread: count ?? 0 };
}
