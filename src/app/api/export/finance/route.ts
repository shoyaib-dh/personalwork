import { getAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { fileResponse } from "@/lib/export";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const u = new URL(req.url).searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  let q = db().from("transactions").select("transaction_date, type, category, amount, payment_method, description")
    .eq("admin_id", admin.id).order("transaction_date", { ascending: false }).limit(50000);
  const from = u.get("from"), to = u.get("to"), type = u.get("type"), category = u.get("category"), method = u.get("method");
  if (from && date.test(from)) q = q.gte("transaction_date", from);
  if (to && date.test(to)) q = q.lte("transaction_date", to);
  if (type === "income" || type === "expense") q = q.eq("type", type);
  if (category) q = q.eq("category", category);
  if (method) q = q.eq("payment_method", method);
  const { data, error } = await q;
  if (error) return new Response("Export failed", { status: 500 });

  const rows = [
    ["Date", "Type", "Category", "Amount", "Payment method", "Description"],
    ...(data ?? []).map((t) => [t.transaction_date, t.type, t.category, Number(t.amount), t.payment_method, t.description ?? ""]),
  ];
  return fileResponse(u.get("format") === "xlsx" ? "xlsx" : "csv", "transactions", rows);
}
