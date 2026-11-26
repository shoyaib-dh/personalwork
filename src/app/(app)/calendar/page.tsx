import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { CalendarClient } from "@/components/events/calendar-client";
import type { EventRow } from "@/components/events/event-dialog";

export const metadata: Metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const admin = await requireAdmin();
  const [events, tasks, projects] = await Promise.all([
    db().from("calendar_events").select("id, title, description, start_at, end_at, all_day, reminder_minutes, is_completed, color, project_id")
      .eq("admin_id", admin.id).order("start_at").limit(3000),
    db().from("tasks").select("id, title, due_date, status").eq("admin_id", admin.id).not("due_date", "is", null).limit(3000),
    db().from("projects").select("id, name").eq("admin_id", admin.id).order("name"),
  ]);
  return (
    <>
      <PageHeader title="Calendar" description="Events and task deadlines in month, week and day views." />
      <CalendarClient events={(events.data ?? []) as EventRow[]} tasks={(tasks.data ?? []) as { id: string; title: string; due_date: string; status: string }[]} projects={projects.data ?? []} />
    </>
  );
}
