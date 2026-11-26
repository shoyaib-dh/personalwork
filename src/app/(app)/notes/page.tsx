import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { NotesClient } from "@/components/notes/notes-client";
import type { NoteCategory, NoteRow } from "@/lib/actions/notes";

export const metadata: Metadata = { title: "My Notes" };
export const dynamic = "force-dynamic";

export default async function NotesPage() {
  const admin = await requireAdmin();
  const [notes, cats, projects] = await Promise.all([
    db().from("notes").select("id, title, description, content, tags, is_pinned, is_favorite, is_archived, category_id, project_id, created_at, updated_at")
      .eq("admin_id", admin.id).order("updated_at", { ascending: false }).limit(2000),
    db().from("note_categories").select("id, name, kind, color").eq("admin_id", admin.id).order("name"),
    db().from("projects").select("id, name").eq("admin_id", admin.id).order("name"),
  ]);
  return (
    <>
      <PageHeader title="My Notes" description="Write, organize and find your notes. Changes save automatically." />
      <NotesClient initialNotes={(notes.data ?? []) as NoteRow[]} initialCategories={(cats.data ?? []) as NoteCategory[]} projects={projects.data ?? []} />
    </>
  );
}
