import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { TasksClient, type TaskRow } from "@/components/tasks/tasks-client";

export const metadata: Metadata = { title: "My Tasks" };
export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const admin = await requireAdmin();
  const [tasks, projects] = await Promise.all([
    db().from("tasks").select("id, title, description, priority, status, category, start_date, due_date, project_id, position, completed_at, created_at")
      .eq("admin_id", admin.id).order("position", { ascending: true }).limit(5000),
    db().from("projects").select("id, name").eq("admin_id", admin.id).order("name"),
  ]);
  return (
    <>
      <PageHeader title="My Tasks" description="Plan, track and complete your work." />
      <TasksClient tasks={(tasks.data ?? []) as TaskRow[]} projects={projects.data ?? []} />
    </>
  );
}
