import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { getReport } from "@/lib/queries/reports";
import { PageHeader } from "@/components/page-header";
import { ReportsClient } from "@/components/reports/reports-client";

export const metadata: Metadata = { title: "Reports & Analytics" };
export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const admin = await requireAdmin();
  const report = await getReport(admin, sp.from, sp.to);
  return (
    <>
      <PageHeader title="Reports & Analytics" description="Productivity, project and financial reports for any date range." />
      <ReportsClient report={report} currency={admin.preferences.currency} />
    </>
  );
}
