"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckCircle2, ExternalLink, ListChecks, Pencil, Plus, RefreshCw, StickyNote, Trash2, Wallet } from "lucide-react";
import { deleteProjectAction, syncProjectProgressAction } from "@/lib/actions/projects";
import { saveTaskAction, setTaskStatusAction } from "@/lib/actions/tasks";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Progress, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { Input } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { StatCard, EmptyState } from "@/components/page-header";
import { Attachments } from "@/components/attachments";
import { DonutChart, SimpleBarChart } from "@/components/charts/charts";
import { ProjectDialog, type ProjectRow } from "./project-dialog";
import { formatDate, formatMoney, label, PRIORITIES, todayISO } from "@/lib/format";
import { priorityTone, statusTone } from "@/lib/ui-maps";
import { cn } from "@/lib/utils";

type T = { id: string; title: string; status: string; priority: string; due_date: string | null };
type N = { id: string; title: string; description: string | null; updated_at: string };

export function ProjectDetail({ project, tasks, notes, currency }: { project: ProjectRow; tasks: T[]; notes: N[]; currency: string }) {
  const router = useRouter();
  const { run, pending } = useRun();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const today = todayISO();

  const done = tasks.filter((t) => t.status === "completed").length;
  const overdue = tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today);
  const daysLeft = project.deadline ? Math.ceil((new Date(`${project.deadline}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000) : null;
  const finished = ["completed", "cancelled"].includes(project.status);

  const statusData = ["todo", "in_progress", "completed", "on_hold"].map((s) => ({ name: label(s), value: tasks.filter((t) => t.status === s).length }));
  const priorityData = PRIORITIES.map((p) => ({ priority: label(p), tasks: tasks.filter((t) => t.priority === p).length }));

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    run(() => saveTaskAction({ title, project_id: project.id }), { onDone: () => setTitle("") });
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2"><Link href="/projects"><ArrowLeft /> All projects</Link></Button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
              <Badge variant={statusTone[project.status]}>{label(project.status)}</Badge>
              <Badge variant={priorityTone[project.priority]}>{label(project.priority)} priority</Badge>
            </div>
            {project.description && <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">{project.description}</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
            <ConfirmDialog title="Delete project?" description="The project will be deleted. Its tasks, notes and files are kept but unlinked."
              onConfirm={() => run(() => deleteProjectAction(project.id), { onDone: () => router.push("/projects"), refresh: false })}
              trigger={<Button variant="outline"><Trash2 className="text-destructive" /> Delete</Button>} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between"><p className="text-xs font-medium text-muted-foreground">Progress</p>
            <Button variant="ghost" size="icon-sm" title="Calculate from tasks" aria-label="Sync progress from tasks" disabled={pending} onClick={() => run(() => syncProjectProgressAction(project.id))}><RefreshCw /></Button></div>
          <p className="mt-1 text-2xl font-semibold">{project.progress}%</p>
          <Progress value={project.progress} className="mt-3" />
        </Card>
        <StatCard label="Tasks completed" value={`${done}/${tasks.length}`} icon={<CheckCircle2 />} tone="green" hint={overdue.length ? `${overdue.length} overdue` : "None overdue"} />
        <StatCard label="Budget" value={<span className="text-xl">{formatMoney(project.budget, currency)}</span>} icon={<Wallet />} tone="slate" />
        <StatCard label="Deadline" value={<span className="text-xl">{project.deadline ? formatDate(project.deadline) : "—"}</span>} icon={<CalendarDays />}
          tone={daysLeft !== null && daysLeft < 0 && !finished ? "red" : "blue"}
          hint={finished ? label(project.status) : daysLeft === null ? "No deadline set" : daysLeft < 0 ? `${Math.abs(daysLeft)} days overdue` : daysLeft === 0 ? "Due today" : `${daysLeft} days left`} />
      </div>

      <Tabs defaultValue="tasks">
        <TabsList>
          <TabsTrigger value="tasks"><ListChecks className="size-4" /> Tasks ({tasks.length})</TabsTrigger>
          <TabsTrigger value="notes"><StickyNote className="size-4" /> Notes ({notes.length})</TabsTrigger>
          <TabsTrigger value="files">Files</TabsTrigger>
          <TabsTrigger value="report">Report</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="space-y-3">
          <form onSubmit={addTask} className="flex gap-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task to this project and press Enter…" maxLength={200} aria-label="New task title" />
            <Button type="submit" disabled={pending || !title.trim()}><Plus /> Add</Button>
          </form>
          {tasks.length === 0 ? (
            <EmptyState icon={<ListChecks />} title="No tasks in this project" description="Add the first task above." className="py-10" />
          ) : (
            <Card className="divide-y overflow-hidden p-0">
              {tasks.map((t) => (
                <div key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                  <input type="checkbox" className="size-4 accent-[var(--blue)]" checked={t.status === "completed"} aria-label={`Complete "${t.title}"`}
                    onChange={() => run(() => setTaskStatusAction(t.id, t.status === "completed" ? "todo" : "completed"))} />
                  <span className={cn("min-w-0 flex-1 truncate text-sm", t.status === "completed" && "text-muted-foreground line-through")}>{t.title}</span>
                  <Badge variant={priorityTone[t.priority]} className="hidden sm:inline-flex">{label(t.priority)}</Badge>
                  {t.due_date && <span className={cn("text-xs", t.status !== "completed" && t.due_date < today ? "font-medium text-destructive" : "text-muted-foreground")}>{formatDate(t.due_date)}</span>}
                </div>
              ))}
            </Card>
          )}
          <Button asChild variant="ghost" size="sm"><Link href="/tasks">Manage in My Tasks <ExternalLink /></Link></Button>
        </TabsContent>

        <TabsContent value="notes" className="space-y-3">
          <Button asChild><Link href={`/notes?new=1&project=${project.id}`}><Plus /> New project note</Link></Button>
          {notes.length === 0 ? (
            <EmptyState icon={<StickyNote />} title="No notes for this project" description="Notes linked to this project appear here." className="py-10" />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {notes.map((n) => (
                <Link key={n.id} href={`/notes?note=${n.id}`}>
                  <Card className="p-4 transition hover:border-blue/40">
                    <p className="font-medium">{n.title}</p>
                    {n.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.description}</p>}
                    <p className="mt-2 text-[11px] text-muted-foreground">Updated {formatDate(n.updated_at)}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="files"><Card className="p-5"><Attachments projectId={project.id} folder="Projects" /></Card></TabsContent>

        <TabsContent value="report" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Tasks by status</CardTitle></CardHeader><CardContent><div className="h-60"><DonutChart data={statusData} /></div></CardContent></Card>
            <Card><CardHeader><CardTitle>Tasks by priority</CardTitle></CardHeader><CardContent><div className="h-60"><SimpleBarChart data={priorityData} xKey="priority" yKey="tasks" name="Tasks" /></div></CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Overview</CardTitle><CardDescription>Summary of schedule and delivery</CardDescription></CardHeader>
            <CardContent>
              <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ["Start date", formatDate(project.start_date)], ["Deadline", formatDate(project.deadline)],
                  ["Budget", formatMoney(project.budget, currency)], ["Status", label(project.status)],
                  ["Tasks completed", `${done} of ${tasks.length}${tasks.length ? ` (${Math.round((done / tasks.length) * 100)}%)` : ""}`],
                  ["Recorded progress", `${project.progress}%`],
                  ["Overdue tasks", String(overdue.length)], ["Linked notes", String(notes.length)],
                ].map(([k, v]) => <div key={k} className="flex justify-between border-b pb-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
              </dl>
              {overdue.length > 0 && (
                <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="font-medium text-destructive">Overdue tasks</p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">{overdue.map((t) => <li key={t.id}>{t.title} · due {formatDate(t.due_date)}</li>)}</ul>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ProjectDialog key={String(editing)} open={editing} onOpenChange={setEditing} project={project} />
    </div>
  );
}
