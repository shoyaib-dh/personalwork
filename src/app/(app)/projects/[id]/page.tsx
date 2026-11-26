import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { ProjectDetail } from "@/components/projects/project-detail";
import type { ProjectRow } from "@/components/projects/project-dialog";

export const metadata: Metadata = { title: "Project" };
export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const admin = await requireAdmin();
  const { data: project } = await db().from("projects")
    .select("id, name, description, status, priority, progress, budget, start_date, deadline, created_at")
    .eq("id", id).eq("admin_id", admin.id).maybeSingle();
  if (!project) notFound();

  const [tasks, notes] = await Promise.all([
    db().from("tasks").select("id, title, status, priority, due_date").eq("project_id", id).eq("admin_id", admin.id).order("position"),
    db().from("notes").select("id, title, description, updated_at").eq("project_id", id).eq("admin_id", admin.id).eq("is_archived", false).order("updated_at", { ascending: false }),
  ]);

  return (
    <ProjectDetail
      project={{ ...project, budget: Number(project.budget) } as ProjectRow}
      tasks={tasks.data ?? []}
      notes={notes.data ?? []}
      currency={admin.preferences.currency}
    />
  );
}
