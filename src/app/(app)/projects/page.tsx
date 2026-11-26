import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { ProjectsClient, type ProjectWithCounts } from "@/components/projects/projects-client";

export const metadata: Metadata = { title: "Projects" };
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const admin = await requireAdmin();
  const [projects, tasks] = await Promise.all([
    db().from("projects").select("id, name, description, status, priority, progress, budget, start_date, deadline, created_at")
      .eq("admin_id", admin.id).order("created_at", { ascending: false }),
    db().from("tasks").select("project_id, status").eq("admin_id", admin.id).not("project_id", "is", null).limit(10000),
  ]);
  const rows: ProjectWithCounts[] = (projects.data ?? []).map((p) => {
    const t = (tasks.data ?? []).filter((x) => x.project_id === p.id);
    return { ...p, budget: Number(p.budget), tasks_total: t.length, tasks_done: t.filter((x) => x.status === "completed").length };
  });
  return (
    <>
      <PageHeader title="Projects" description="Organize work into projects with budgets, deadlines and progress." />
      <ProjectsClient projects={rows} currency={admin.preferences.currency} />
    </>
  );
}
