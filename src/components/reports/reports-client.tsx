"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, FileText, Gauge, ListTodo, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import type { Report } from "@/lib/queries/reports";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Progress } from "@/components/ui/misc";
import { StatCard } from "@/components/page-header";
import { DonutChart, EmptyChart, IncomeExpenseChart, SimpleBarChart, TrendChart } from "@/components/charts/charts";
import { format, startOfMonth, subDays } from "date-fns";
import { currencySymbol, formatMoney, label } from "@/lib/format";

export function ReportsClient({ report: r, currency }: { report: Report; currency: string }) {
  const router = useRouter();
  const [from, setFrom] = useState(r.from);
  const [to, setTo] = useState(r.to);
  const [pdfBusy, setPdfBusy] = useState(false);
  const sym = currencySymbol(currency);

  const go = (f: string, t: string) => { setFrom(f); setTo(t); router.push(`/reports?from=${f}&to=${t}`); };
  const preset = (days: number) => { const t = new Date(); go(format(subDays(t, days - 1), "yyyy-MM-dd"), format(t, "yyyy-MM-dd")); };
  const q = `from=${r.from}&to=${r.to}`;

  async function exportPdf() {
    setPdfBusy(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const doc = new jsPDF();
      const money = (n: number) => `${currency} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      let y = 16;
      doc.setFontSize(18); doc.text("POMS Report", 14, y);
      doc.setFontSize(10); doc.setTextColor(100); doc.text(`${r.from} to ${r.to}`, 14, (y += 7)); doc.setTextColor(0);
      const next = () => ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10);
      const head = { fillColor: [20, 48, 107] as [number, number, number] };

      autoTable(doc, { startY: y + 4, head: [["Summary", "Value"]], headStyles: head, body: [
        ["Tasks created", r.summary.created], ["Tasks completed", r.summary.completed], ["Tasks due in range", r.summary.due],
        ["Completion rate", `${r.summary.completionRate}%`], ["Overdue now", r.summary.overdueNow],
        ["Activities completed", `${r.summary.activitiesDone}/${r.summary.activitiesTotal}`],
        ["Income", money(r.summary.income)], ["Expenses", money(r.summary.expense)], ["Net", money(r.summary.net)],
      ] });
      if (r.weekly.length) autoTable(doc, { startY: next(), head: [["Week of", "Created", "Completed"]], headStyles: head, body: r.weekly.map((w) => [w.label, w.created, w.completed]) });
      if (r.monthly.length) autoTable(doc, { startY: next(), head: [["Month", "Due", "Completed", "Rate"]], headStyles: head, body: r.monthly.map((m) => [m.label, m.due, m.completed, `${m.rate}%`]) });
      if (r.projects.length) autoTable(doc, { startY: next(), head: [["Project", "Status", "Progress", "Tasks done"]], headStyles: head, body: r.projects.map((p) => [p.name, label(p.status), `${p.progress}%`, `${p.done}/${p.tasks}`]) });
      if (r.finance.monthly.length) autoTable(doc, { startY: next(), head: [["Month", "Income", "Expense"]], headStyles: head, body: r.finance.monthly.map((m) => [m.month, money(m.income), money(m.expense)]) });
      doc.save(`poms-report-${r.from}_to_${r.to}.pdf`);
    } catch {
      toast.error("Could not generate the PDF.");
    } finally {
      setPdfBusy(false);
    }
  }

  const hasTaskData = r.daily.some((d) => d.completed || d.created || d.activities);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (from && to) go(from, to); }}>
            <label className="grid gap-1 text-xs text-muted-foreground">From<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required className="w-40" /></label>
            <label className="grid gap-1 text-xs text-muted-foreground">To<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} required className="w-40" /></label>
            <Button type="submit">Apply range</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => preset(7)}>7 days</Button>
            <Button variant="outline" size="sm" onClick={() => preset(30)}>30 days</Button>
            <Button variant="outline" size="sm" onClick={() => preset(90)}>90 days</Button>
            <Button variant="outline" size="sm" onClick={() => go(format(startOfMonth(new Date()), "yyyy-MM-dd"), format(new Date(), "yyyy-MM-dd"))}>This month</Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
          <Button asChild size="sm" variant="outline"><a href={`/api/export/report?${q}&format=csv`}><Download /> CSV</a></Button>
          <Button asChild size="sm" variant="outline"><a href={`/api/export/report?${q}&format=xlsx`}><Download /> Excel</a></Button>
          <Button size="sm" variant="outline" onClick={() => void exportPdf()} disabled={pdfBusy}>{pdfBusy ? <Loader2 className="animate-spin" /> : <FileText />} PDF</Button>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tasks completed" value={r.summary.completed} icon={<CheckCircle2 />} tone="green" hint={`${r.summary.created} created in range`} />
        <StatCard label="Completion rate" value={`${r.summary.completionRate}%`} icon={<Gauge />} hint={`${r.summary.due} tasks due in range`} />
        <StatCard label="Overdue now" value={r.summary.overdueNow} icon={<ListTodo />} tone="red" />
        <StatCard label="Net cash flow" value={<span className="text-xl">{formatMoney(r.summary.net, currency)}</span>} icon={r.summary.net >= 0 ? <TrendingUp /> : <TrendingDown />} tone={r.summary.net >= 0 ? "green" : "red"}
          hint={`${sym}${r.summary.income.toLocaleString()} in · ${sym}${r.summary.expense.toLocaleString()} out`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Daily productivity</CardTitle><CardDescription>Tasks created, tasks completed and activities finished per day</CardDescription></CardHeader>
          <CardContent><div className="h-72">{hasTaskData ? (
            <TrendChart data={r.daily} xKey="label" series={[{ key: "created", name: "Tasks created", color: "#64748b" }, { key: "completed", name: "Tasks completed", color: "#2563eb" }, { key: "activities", name: "Activities done", color: "#22c55e" }]} />
          ) : <EmptyChart message="No task activity in this range" />}</div></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Weekly task report</CardTitle><CardDescription>Created vs completed (weeks start Saturday)</CardDescription></CardHeader>
          <CardContent><div className="h-64">{r.weekly.length ? <TrendChart data={r.weekly} xKey="label" series={[{ key: "created", name: "Created", color: "#64748b" }, { key: "completed", name: "Completed", color: "#2563eb" }]} /> : <EmptyChart />}</div></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Monthly task completion</CardTitle><CardDescription>Share of tasks due that month which are completed</CardDescription></CardHeader>
          <CardContent><div className="h-64"><SimpleBarChart data={r.monthly} xKey="label" yKey="rate" name="Completion %" color="#14306b" /></div></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Income &amp; expenses</CardTitle><CardDescription>By month within the range</CardDescription></CardHeader>
          <CardContent><div className="h-64">{r.finance.monthly.length ? <IncomeExpenseChart data={r.finance.monthly} currency={sym} /> : <EmptyChart message="No transactions in this range" />}</div></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Expenses by category</CardTitle><CardDescription>Top categories in the range</CardDescription></CardHeader>
          <CardContent><div className="h-64"><DonutChart data={r.finance.categories} valueFormatter={(v) => formatMoney(v, currency)} /></div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Project progress</CardTitle><CardDescription>Current status of all projects</CardDescription></CardHeader>
        <CardContent>
          {r.projects.length === 0 ? <EmptyChart message="No projects yet" /> : (
            <div className="space-y-4">
              {r.projects.map((p) => (
                <div key={p.name}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{label(p.status)} · {p.done}/{p.tasks} tasks · {p.progress}%</span>
                  </div>
                  <Progress value={p.progress} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
