import { getAdmin } from "@/lib/auth/guard";
import { fileResponse, type Cell } from "@/lib/export";
import { getReport } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  const u = new URL(req.url).searchParams;
  const r = await getReport(admin, u.get("from") ?? undefined, u.get("to") ?? undefined);

  const rows: Cell[][] = [
    ["POMS report", `${r.from} to ${r.to}`], [],
    ["Summary"],
    ["Tasks created", r.summary.created], ["Tasks completed", r.summary.completed], ["Tasks due in range", r.summary.due],
    ["Completion rate (%)", r.summary.completionRate], ["Overdue now", r.summary.overdueNow],
    ["Activities completed", `${r.summary.activitiesDone}/${r.summary.activitiesTotal}`],
    [`Income (${admin.preferences.currency})`, r.summary.income], [`Expenses (${admin.preferences.currency})`, r.summary.expense], [`Net (${admin.preferences.currency})`, r.summary.net], [],
    ["Daily productivity"], ["Date", "Tasks created", "Tasks completed", "Activities completed"],
    ...r.daily.map((d) => [d.date, d.created, d.completed, d.activities]), [],
    ["Weekly task report (weeks start Saturday)"], ["Week of", "Created", "Completed"], ...r.weekly.map((w) => [w.label, w.created, w.completed]), [],
    ["Monthly task completion"], ["Month", "Tasks due", "Completed", "Rate (%)"], ...r.monthly.map((m) => [m.label, m.due, m.completed, m.rate]), [],
    ["Project progress"], ["Project", "Status", "Progress (%)", "Tasks", "Completed tasks", "Deadline"],
    ...r.projects.map((p) => [p.name, p.status, p.progress, p.tasks, p.done, p.deadline ?? ""]), [],
    ["Income and expenses"], ["Month", "Income", "Expense"], ...r.finance.monthly.map((m) => [m.month, m.income, m.expense]),
  ];
  return fileResponse(u.get("format") === "xlsx" ? "xlsx" : "csv", "report", rows);
}
