import "server-only";
import { db } from "@/lib/supabase";
import type { Admin } from "@/lib/auth/guard";
import { addDaysStr, endOfDayInTz, formatInTz, monthStartStr, startOfDayInTz, todayInTz } from "@/lib/time";

export type DeadlineItem = { id: string; title: string; due: string; kind: "task" | "project"; priority?: string };

export async function getDashboardData(admin: Admin) {
  const today = todayInTz();
  const sixMonthsAgo = (() => {
    const [y, m] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10);
  })();
  const monthStart = monthStartStr(today);

  const [tasksR, projectsR, notesR, txR, actR] = await Promise.all([
    db().from("tasks").select("id, title, status, priority, due_date, completed_at").eq("admin_id", admin.id).limit(5000),
    db().from("projects").select("id, name, status, deadline, progress").eq("admin_id", admin.id),
    db().from("notes").select("id", { count: "exact", head: true }).eq("admin_id", admin.id).eq("is_archived", false),
    db().from("transactions").select("type, amount, transaction_date").eq("admin_id", admin.id).gte("transaction_date", sixMonthsAgo),
    db().from("activity_logs").select("id, action, entity_type, description, created_at").eq("admin_id", admin.id)
      .order("created_at", { ascending: false }).limit(8),
  ]);

  const tasks = tasksR.data ?? [];
  const projects = projectsR.data ?? [];

  const dueToday = tasks.filter((t) => t.due_date === today);
  const completedToday = tasks.filter((t) => t.completed_at && t.completed_at >= startOfDayInTz(today).toISOString() && t.completed_at < endOfDayInTz(today).toISOString());
  const todayTotal = dueToday.length;
  const todayDone = dueToday.filter((t) => t.status === "completed").length;
  const overdue = tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today).length;
  const pending = tasks.filter((t) => t.status !== "completed" && t.due_date === today).length;
  const productivity = todayTotal > 0 ? Math.round((todayDone / todayTotal) * 100) : completedToday.length > 0 ? 100 : 0;

  // Completed per day, last 7 days
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const day = addDaysStr(today, i - 6);
    const from = startOfDayInTz(day).toISOString();
    const to = endOfDayInTz(day).toISOString();
    return {
      day: formatInTz(startOfDayInTz(day), { weekday: "short" }),
      completed: tasks.filter((t) => t.completed_at && t.completed_at >= from && t.completed_at < to).length,
    };
  });

  const statusDist = [
    { name: "To Do", value: tasks.filter((t) => t.status === "todo").length },
    { name: "In Progress", value: tasks.filter((t) => t.status === "in_progress").length },
    { name: "Completed", value: tasks.filter((t) => t.status === "completed").length },
    { name: "On Hold", value: tasks.filter((t) => t.status === "on_hold").length },
  ];

  // Finance
  const months: { key: string; month: string; income: number; expense: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const [y, m] = today.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    months.push({ key: d.toISOString().slice(0, 7), month: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }), income: 0, expense: 0 });
  }
  for (const t of txR.data ?? []) {
    const bucket = months.find((m) => m.key === String(t.transaction_date).slice(0, 7));
    if (bucket) bucket[t.type as "income" | "expense"] += Number(t.amount);
  }
  const thisMonth = (txR.data ?? []).filter((t) => String(t.transaction_date) >= monthStart);
  const income = thisMonth.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = thisMonth.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);

  // Upcoming deadlines (next 14 days, plus overdue)
  const horizon = addDaysStr(today, 14);
  const deadlines: DeadlineItem[] = [
    ...tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date <= horizon)
      .map((t) => ({ id: t.id, title: t.title, due: t.due_date as string, kind: "task" as const, priority: t.priority })),
    ...projects.filter((p) => !["completed", "cancelled"].includes(p.status) && p.deadline && p.deadline <= horizon)
      .map((p) => ({ id: p.id, title: p.name, due: p.deadline as string, kind: "project" as const })),
  ].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 8);

  return {
    today, todayTotal, todayDone, pending, overdue, productivity,
    activeProjects: projects.filter((p) => p.status === "active").length,
    totalNotes: notesR.count ?? 0,
    income, expense, weekly, statusDist, finance: months,
    deadlines,
    activities: (actR.data ?? []) as { id: string; action: string; entity_type: string; description: string; created_at: string }[],
  };
}
