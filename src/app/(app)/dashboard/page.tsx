import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarClock, CheckCircle2, CheckSquare, Clock3, FolderKanban,
  ListTodo, StickyNote, Target, Wallet,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/guard";
import { getDashboardData } from "@/lib/queries/dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Progress } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { EmptyState, StatCard } from "@/components/page-header";
import { DonutChart, IncomeExpenseChart, WeeklyCompletedChart } from "@/components/charts/charts";
import { Greeting, LiveClock } from "@/components/live-clock";
import { currencySymbol, formatDate, formatDateTime, formatMoney, label } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const QUICK = [
  { href: "/tasks?new=1", label: "New task", icon: CheckSquare },
  { href: "/notes?new=1", label: "New note", icon: StickyNote },
  { href: "/planner?new=1", label: "Schedule activity", icon: CalendarClock },
  { href: "/projects?new=1", label: "New project", icon: FolderKanban },
  { href: "/finance?new=1", label: "Add transaction", icon: Wallet },
];

export default async function DashboardPage() {
  const admin = await requireAdmin();
  const d = await getDashboardData(admin);
  const cur = admin.preferences.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight"><Greeting name={admin.display_name ?? admin.username} /></h1>
          <p className="mt-1 text-sm text-muted-foreground">Here&apos;s what&apos;s happening in your office today.</p>
        </div>
        <LiveClock />
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK.map(({ href, label: l, icon: Icon }) => (
          <Button key={href} asChild variant="outline" size="sm"><Link href={href}><Icon /> {l}</Link></Button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Today's tasks" value={d.todayTotal} icon={<ListTodo />} hint="Due today" />
        <StatCard label="Completed" value={d.todayDone} icon={<CheckCircle2 />} tone="green" hint="Of today's tasks" />
        <StatCard label="Pending" value={d.pending} icon={<Clock3 />} tone="amber" hint="Still to do today" />
        <StatCard label="Overdue" value={d.overdue} icon={<AlertTriangle />} tone="red" hint="Past their deadline" />
        <StatCard label="Active projects" value={d.activeProjects} icon={<FolderKanban />} tone="slate" />
        <StatCard label="Total notes" value={d.totalNotes} icon={<StickyNote />} tone="slate" hint="Excluding archived" />
        <StatCard
          label="This month"
          value={<span className="text-xl">{formatMoney(d.income - d.expense, cur)}</span>}
          icon={<Wallet />}
          tone={d.income - d.expense >= 0 ? "green" : "red"}
          hint={`${currencySymbol(cur)}${d.income.toLocaleString()} in · ${currencySymbol(cur)}${d.expense.toLocaleString()} out`}
        />
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Daily productivity</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight">{d.productivity}%</p>
            </div>
            <div className="flex size-10 items-center justify-center rounded-lg bg-blue/10 text-blue"><Target className="size-5" /></div>
          </div>
          <Progress value={d.productivity} className="mt-3" />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Tasks completed</CardTitle><CardDescription>Last 7 days</CardDescription></CardHeader>
          <CardContent><div className="h-64"><WeeklyCompletedChart data={d.weekly} /></div></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Task status</CardTitle><CardDescription>All tasks</CardDescription></CardHeader>
          <CardContent><div className="h-64"><DonutChart data={d.statusDist} /></div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Income vs expenses</CardTitle><CardDescription>Last 6 months</CardDescription></CardHeader>
        <CardContent><div className="h-64"><IncomeExpenseChart data={d.finance} currency={currencySymbol(cur)} /></div></CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Upcoming deadlines</CardTitle><CardDescription>Next 14 days and anything overdue</CardDescription></CardHeader>
          <CardContent>
            {d.deadlines.length === 0 ? (
              <EmptyState icon={<CalendarClock />} title="No upcoming deadlines" description="Tasks and projects with deadlines will appear here." className="py-8" />
            ) : (
              <ul className="divide-y">
                {d.deadlines.map((x) => {
                  const late = x.due < d.today;
                  return (
                    <li key={`${x.kind}-${x.id}`} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link href={x.kind === "task" ? "/tasks" : `/projects/${x.id}`} className="block truncate text-sm font-medium hover:underline">{x.title}</Link>
                        <p className="text-xs text-muted-foreground capitalize">{x.kind}{x.priority ? ` · ${label(x.priority)}` : ""}</p>
                      </div>
                      <Badge variant={late ? "danger" : x.due === d.today ? "warning" : "secondary"}>{late ? "Overdue · " : ""}{formatDate(x.due, admin.preferences.date_format)}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle><CardDescription>Latest actions in your workspace</CardDescription></CardHeader>
          <CardContent>
            {d.activities.length === 0 ? (
              <EmptyState icon={<Activity />} title="No activity yet" description="Your actions will be tracked here automatically." className="py-8" />
            ) : (
              <ul className="space-y-3">
                {d.activities.map((a) => (
                  <li key={a.id} className="flex items-start gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue" />
                    <div className="min-w-0">
                      <p className="text-sm">{a.description}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4"><Button asChild variant="ghost" size="sm"><Link href="/activity">View all activity <ArrowUpRight /></Link></Button></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
