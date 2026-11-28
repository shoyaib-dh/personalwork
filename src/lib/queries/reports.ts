import "server-only";
import { db } from "@/lib/supabase";
import type { Admin } from "@/lib/auth/guard";
import { addDaysStr, endOfDayInTz, startOfDayInTz, todayInTz } from "@/lib/time";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function resolveRange(from?: string, to?: string) {
  const today = todayInTz();
  let end = to && DATE.test(to) ? to : today;
  let start = from && DATE.test(from) ? from : addDaysStr(end, -29);
  if (start > end) [start, end] = [end, start];
  if (new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime() > 366 * 86_400_000) start = addDaysStr(end, -366);
  return { from: start, to: end };
}

const dayOf = (iso: string) => todayInTz(new Date(iso));
function weekStart(day: string) {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDaysStr(day, -((dow + 1) % 7)); // weeks start on Saturday
}
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

export async function getReport(admin: Admin, fromQ?: string, toQ?: string) {
  const { from, to } = resolveRange(fromQ, toQ);
  const fromTs = startOfDayInTz(from).toISOString();
  const toTs = endOfDayInTz(to).toISOString();
  const today = todayInTz();

  const [tasksR, eventsR, projectsR, txR] = await Promise.all([
    db().from("tasks").select("id, status, due_date, created_at, completed_at, project_id").eq("admin_id", admin.id).limit(10000),
    db().from("calendar_events").select("id, is_completed, start_at").eq("admin_id", admin.id).gte("start_at", fromTs).lt("start_at", toTs).limit(10000),
    db().from("projects").select("id, name, status, progress, deadline").eq("admin_id", admin.id).order("name"),
    db().from("transactions").select("type, amount, category, transaction_date").eq("admin_id", admin.id).gte("transaction_date", from).lte("transaction_date", to).limit(20000),
  ]);
  const tasks = tasksR.data ?? [];
  const events = eventsR.data ?? [];
  const projects = projectsR.data ?? [];
  const tx = txR.data ?? [];

  const days: string[] = [];
  for (let d = from; d <= to; d = addDaysStr(d, 1)) days.push(d);

  const completedByDay = new Map<string, number>();
  const createdByDay = new Map<string, number>();
  tasks.forEach((t) => {
    if (t.completed_at && t.completed_at >= fromTs && t.completed_at < toTs) completedByDay.set(dayOf(t.completed_at), (completedByDay.get(dayOf(t.completed_at)) ?? 0) + 1);
    if (t.created_at >= fromTs && t.created_at < toTs) createdByDay.set(dayOf(t.created_at), (createdByDay.get(dayOf(t.created_at)) ?? 0) + 1);
  });
  const activitiesByDay = new Map<string, number>();
  events.filter((e) => e.is_completed).forEach((e) => activitiesByDay.set(dayOf(e.start_at), (activitiesByDay.get(dayOf(e.start_at)) ?? 0) + 1));

  const daily = days.map((d) => ({ date: d, label: shortDay(d), completed: completedByDay.get(d) ?? 0, created: createdByDay.get(d) ?? 0, activities: activitiesByDay.get(d) ?? 0 }));

  const weeklyMap = new Map<string, { created: number; completed: number }>();
  daily.forEach((d) => {
    const k = weekStart(d.date);
    const cur = weeklyMap.get(k) ?? { created: 0, completed: 0 };
    weeklyMap.set(k, { created: cur.created + d.created, completed: cur.completed + d.completed });
  });
  const weekly = Array.from(weeklyMap, ([k, v]) => ({ label: `${shortDay(k)}`, ...v }));

  const tasksDue = tasks.filter((t) => t.due_date && t.due_date >= from && t.due_date <= to);
  const monthlyMap = new Map<string, { due: number; completed: number }>();
  tasksDue.forEach((t) => {
    const k = (t.due_date as string).slice(0, 7);
    const cur = monthlyMap.get(k) ?? { due: 0, completed: 0 };
    monthlyMap.set(k, { due: cur.due + 1, completed: cur.completed + (t.status === "completed" ? 1 : 0) });
  });
  const monthly = Array.from(monthlyMap, ([k, v]) => ({
    label: new Date(`${k}-01T00:00:00Z`).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }), key: k, ...v,
    rate: v.due ? Math.round((v.completed / v.due) * 100) : 0,
  })).sort((a, b) => a.key.localeCompare(b.key));

  const projectRows = projects.map((p) => {
    const pt = tasks.filter((t) => t.project_id === p.id);
    return { name: p.name, status: p.status, progress: p.progress, deadline: p.deadline, tasks: pt.length, done: pt.filter((t) => t.status === "completed").length };
  });

  const finMonthly = new Map<string, { income: number; expense: number }>();
  const cat = new Map<string, number>();
  tx.forEach((t) => {
    const k = String(t.transaction_date).slice(0, 7);
    const cur = finMonthly.get(k) ?? { income: 0, expense: 0 };
    cur[t.type as "income" | "expense"] += Number(t.amount);
    finMonthly.set(k, cur);
    if (t.type === "expense") cat.set(t.category, (cat.get(t.category) ?? 0) + Number(t.amount));
  });
  const income = tx.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = tx.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);

  const completedInRange = daily.reduce((s, d) => s + d.completed, 0);
  const dueDone = tasksDue.filter((t) => t.status === "completed").length;

  return {
    from, to,
    summary: {
      created: daily.reduce((s, d) => s + d.created, 0),
      completed: completedInRange,
      due: tasksDue.length,
      completionRate: tasksDue.length ? Math.round((dueDone / tasksDue.length) * 100) : 0,
      overdueNow: tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today).length,
      activitiesDone: events.filter((e) => e.is_completed).length,
      activitiesTotal: events.length,
      income, expense, net: income - expense,
    },
    daily, weekly, monthly, projects: projectRows,
    finance: {
      monthly: Array.from(finMonthly, ([k, v]) => ({ key: k, month: new Date(`${k}-01T00:00:00Z`).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }), ...v })).sort((a, b) => a.key.localeCompare(b.key)),
      categories: Array.from(cat, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8),
    },
  };
}

export type Report = Awaited<ReturnType<typeof getReport>>;
