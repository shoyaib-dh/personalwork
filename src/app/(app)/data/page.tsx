import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { DataClient, type DataRecord } from "@/components/data/data-client";
import type { CField } from "@/lib/data-utils";

export const metadata: Metadata = { title: "Data Manager" };
export const dynamic = "force-dynamic";

export default async function DataPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const admin = await requireAdmin();
  const { data: categories } = await db().from("data_categories").select("id, name, description").eq("admin_id", admin.id).order("name");
  const cats = categories ?? [];
  const current = cats.find((x) => x.id === c) ?? cats[0] ?? null;

  let fields: CField[] = [];
  let records: DataRecord[] = [];
  if (current) {
    const [f, r] = await Promise.all([
      db().from("custom_fields").select("id, label, field_key, field_type, options, is_required, position").eq("category_id", current.id).eq("admin_id", admin.id).order("position"),
      db().from("custom_records").select("id, title, data, created_at, updated_at").eq("category_id", current.id).eq("admin_id", admin.id).order("created_at", { ascending: false }).limit(5000),
    ]);
    fields = (f.data ?? []) as CField[];
    records = (r.data ?? []) as DataRecord[];
  }
  return (
    <>
      <PageHeader title="Data Manager" description="Flexible records with your own categories and custom fields." />
      <DataClient categories={cats} current={current} fields={fields} records={records} />
    </>
  );
}
