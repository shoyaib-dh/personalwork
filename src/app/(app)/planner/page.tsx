import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { PlannerClient } from "@/components/events/planner-client";
import type { EventRow } from "@/components/events/event-dialog";

export const metadata: Metadata = { title: "Daily Planner" };
export const dynamic = "force-dynamic";

export default async function PlannerPage() {
  const admin = await requireAdmin();
  const [events, projects] = await Promise.all([
    db().from("calendar_events").select("id, title, description, start_at, end_at, all_day, reminder_minutes, is_completed, color, project_id")
      .eq("admin_id", admin.id).order("start_at").limit(3000),
    db().from("projects").select("id, name").eq("admin_id", admin.id).order("name"),
  ]);
  return (
    <>
      <PageHeader title="Daily Planner" description="Schedule your day with times, reminders and progress tracking." />
      <PlannerClient events={(events.data ?? []) as EventRow[]} projects={projects.data ?? []} />
    </>
  );
}
