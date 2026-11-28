import { getAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { fileResponse } from "@/lib/export";
import type { CField } from "@/lib/data-utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  const u = new URL(req.url).searchParams;
  const categoryId = u.get("category") ?? "";

  const { data: cat } = await db().from("data_categories").select("name").eq("id", categoryId).eq("admin_id", admin.id).maybeSingle();
  if (!cat) return new Response("Not found", { status: 404 });

  const [{ data: fields }, { data: records }] = await Promise.all([
    db().from("custom_fields").select("label, field_key").eq("category_id", categoryId).eq("admin_id", admin.id).order("position"),
    db().from("custom_records").select("title, data, created_at").eq("category_id", categoryId).eq("admin_id", admin.id).order("created_at", { ascending: false }).limit(50000),
  ]);
  const fs = (fields ?? []) as Pick<CField, "label" | "field_key">[];
  const rows = [
    ["Title", ...fs.map((f) => f.label), "Created"],
    ...(records ?? []).map((r) => [r.title, ...fs.map((f) => (r.data as Record<string, string | number | null>)?.[f.field_key] ?? ""), String(r.created_at).slice(0, 10)]),
  ];
  const base = `${cat.name.replace(/[^\w-]+/g, "_").slice(0, 40) || "records"}`;
  return fileResponse(u.get("format") === "xlsx" ? "xlsx" : "csv", base, rows);
}
