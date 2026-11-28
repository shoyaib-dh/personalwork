import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { FinanceClient, type Tx } from "@/components/finance/finance-client";

export const metadata: Metadata = { title: "Finance" };
export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const admin = await requireAdmin();
  const { data } = await db().from("transactions")
    .select("id, type, amount, category, payment_method, description, transaction_date")
    .eq("admin_id", admin.id).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).limit(10000);
  const rows = (data ?? []).map((t) => ({ ...t, amount: Number(t.amount) })) as Tx[];
  return (
    <>
      <PageHeader title="Finance" description="Track income and expenses, and export reports." />
      <FinanceClient transactions={rows} currency={admin.preferences.currency} />
    </>
  );
}
