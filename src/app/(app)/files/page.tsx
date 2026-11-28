import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { FilesClient } from "@/components/files/files-client";
import type { FileRow } from "@/lib/actions/files";

export const metadata: Metadata = { title: "File Manager" };
export const dynamic = "force-dynamic";

export default async function FilesPage() {
  const admin = await requireAdmin();
  const [files, projects, tasks] = await Promise.all([
    db().from("files").select("id, name, description, folder, mime_type, size_bytes, project_id, task_id, created_at").eq("admin_id", admin.id).order("created_at", { ascending: false }).limit(5000),
    db().from("projects").select("id, name").eq("admin_id", admin.id).order("name"),
    db().from("tasks").select("id, title").eq("admin_id", admin.id).order("created_at", { ascending: false }).limit(500),
  ]);
  return (
    <>
      <PageHeader title="File Manager" description="Securely store documents and link them to projects and tasks." />
      <FilesClient files={(files.data ?? []) as FileRow[]} projects={projects.data ?? []} tasks={tasks.data ?? []} />
    </>
  );
}
