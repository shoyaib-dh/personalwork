"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, FolderKanban, Plus, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, Progress } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/page-header";
import { ProjectDialog, type ProjectRow } from "./project-dialog";
import { formatDate, formatMoney, label, PROJECT_STATUSES } from "@/lib/format";
import { priorityTone, statusTone } from "@/lib/ui-maps";
import { todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ProjectWithCounts = ProjectRow & { tasks_total: number; tasks_done: number };

export function ProjectsClient({ projects, currency }: { projects: ProjectWithCounts[]; currency: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1") { setOpen(true); router.replace("/projects"); }
  }, [params, router]);

  const list = useMemo(() => projects.filter((p) => (status === "all" || p.status === status) && (!q.trim() || `${p.name} ${p.description ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))), [projects, q, status]);
  const today = todayISO();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects…" className="pl-9" aria-label="Search projects" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44" aria-label="Filter by status">
          <option value="all">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select>
        <Button onClick={() => setOpen(true)}><Plus /> New project</Button>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<FolderKanban />} title={projects.length === 0 ? "No projects yet" : "No projects match"}
          description={projects.length === 0 ? "Create a project to group tasks, notes and files together." : "Try a different search or status."}
          action={projects.length === 0 ? <Button onClick={() => setOpen(true)}><Plus /> New project</Button> : undefined} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const late = p.deadline && p.deadline < today && !["completed", "cancelled"].includes(p.status);
            return (
              <Link key={p.id} href={`/projects/${p.id}`} className="group">
                <Card className="h-full p-5 transition group-hover:border-blue/40 group-hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-1 font-semibold">{p.name}</h3>
                    <Badge variant={priorityTone[p.priority]}>{label(p.priority)}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 min-h-8 text-xs text-muted-foreground">{p.description || "No description"}</p>
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs"><Badge variant={statusTone[p.status]}>{label(p.status)}</Badge><span className="font-medium">{p.progress}%</span></div>
                    <Progress value={p.progress} />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <span className={cn("flex items-center gap-1.5", late && "font-medium text-destructive")}><CalendarDays className="size-3.5" />{p.deadline ? formatDate(p.deadline) : "No deadline"}</span>
                    <span className="flex items-center gap-1.5"><Wallet className="size-3.5" />{formatMoney(p.budget, currency)}</span>
                    <span className="col-span-2">{p.tasks_done}/{p.tasks_total} tasks done</span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <ProjectDialog key={String(open)} open={open} onOpenChange={setOpen} project={null} onSaved={(id) => router.push(`/projects/${id}`)} />
    </div>
  );
}
