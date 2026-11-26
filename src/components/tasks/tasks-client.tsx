"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subDays, subMonths, subWeeks,
} from "date-fns";
import {
  closestCorners, DndContext, DragOverlay, PointerSensor, TouchSensor, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle, CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Columns3, GripVertical, List, Loader2, MoreHorizontal,
  Pencil, Plus, Search, Trash2,
} from "lucide-react";
import { deleteTaskAction, reorderTasksAction, saveTaskAction, setTaskStatusAction } from "@/lib/actions/tasks";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Badge, Tabs, TabsList, TabsTrigger } from "@/components/ui/misc";
import { Input, Select, Field, Textarea } from "@/components/ui/form";
import {
  ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";
import { Attachments } from "@/components/attachments";
import { Card } from "@/components/ui/card";
import { formatDate, label, PRIORITIES, TASK_STATUSES } from "@/lib/format";
import { priorityTone, statusTone } from "@/lib/ui-maps";
import { cn } from "@/lib/utils";

export type TaskRow = {
  id: string; title: string; description: string | null; priority: string; status: string; category: string | null;
  start_date: string | null; due_date: string | null; project_id: string | null; position: number; completed_at: string | null; created_at: string;
};
type Project = { id: string; name: string };
type View = "list" | "board" | "day" | "week" | "month";

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const STATUS_RANK: Record<string, number> = { in_progress: 0, todo: 1, on_hold: 2, completed: 3 };

const todayStr = () => format(new Date(), "yyyy-MM-dd");
const isOverdue = (t: TaskRow) => t.status !== "completed" && !!t.due_date && t.due_date < todayStr();

export function TasksClient({ tasks, projects }: { tasks: TaskRow[]; projects: Project[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { run } = useRun();

  const [view, setView] = useState<View>("list");
  const [cursor, setCursor] = useState(() => new Date());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [project, setProject] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sort, setSort] = useState("priority");
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setOpen(true);
      router.replace("/tasks");
    }
  }, [params, router]);

  const categories = useMemo(() => Array.from(new Set(tasks.map((t) => t.category).filter(Boolean) as string[])).sort(), [tasks]);
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name;

  const period = useMemo(() => {
    if (view === "day") return { from: format(cursor, "yyyy-MM-dd"), to: format(cursor, "yyyy-MM-dd"), title: format(cursor, "EEEE, dd MMM yyyy") };
    if (view === "week") {
      const s = startOfWeek(cursor, { weekStartsOn: 6 }), e = endOfWeek(cursor, { weekStartsOn: 6 });
      return { from: format(s, "yyyy-MM-dd"), to: format(e, "yyyy-MM-dd"), title: `${format(s, "dd MMM")} – ${format(e, "dd MMM yyyy")}` };
    }
    if (view === "month") {
      return { from: format(startOfMonth(cursor), "yyyy-MM-dd"), to: format(endOfMonth(cursor), "yyyy-MM-dd"), title: format(cursor, "MMMM yyyy") };
    }
    return null;
  }, [view, cursor]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (needle && !`${t.title} ${t.description ?? ""} ${t.category ?? ""}`.toLowerCase().includes(needle)) return false;
      if (status !== "all" && t.status !== status) return false;
      if (priority !== "all" && t.priority !== priority) return false;
      if (category !== "all" && t.category !== category) return false;
      if (project !== "all" && (project === "none" ? t.project_id : t.project_id !== project)) return false;
      if (overdueOnly && !isOverdue(t)) return false;
      if (period) {
        const a = t.start_date ?? t.due_date, b = t.due_date ?? t.start_date;
        if (!a || !b) return false;
        if (b < period.from || a > period.to) return false;
      }
      return true;
    });
    return list.sort((x, y) => {
      if (sort === "priority") return (PRIORITY_RANK[x.priority] - PRIORITY_RANK[y.priority]) || (x.due_date ?? "9").localeCompare(y.due_date ?? "9");
      if (sort === "status") return (STATUS_RANK[x.status] - STATUS_RANK[y.status]) || (PRIORITY_RANK[x.priority] - PRIORITY_RANK[y.priority]);
      if (sort === "created") return y.created_at.localeCompare(x.created_at);
      return (x.due_date ?? "9999").localeCompare(y.due_date ?? "9999");
    });
  }, [tasks, q, status, priority, category, project, overdueOnly, period, sort]);

  function shift(dir: 1 | -1) {
    setCursor((c) => (view === "day" ? (dir > 0 ? addDays(c, 1) : subDays(c, 1)) : view === "week" ? (dir > 0 ? addWeeks(c, 1) : subWeeks(c, 1)) : dir > 0 ? addMonths(c, 1) : subMonths(c, 1)));
  }

  const openNew = () => { setEditing(null); setOpen(true); };
  const openEdit = (t: TaskRow) => { setEditing(t); setOpen(true); };
  const toggle = (t: TaskRow) => run(() => setTaskStatusAction(t.id, t.status === "completed" ? "todo" : "completed"));
  const remove = (t: TaskRow) => run(() => deleteTaskAction(t.id));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="list"><List className="size-4" /> List</TabsTrigger>
            <TabsTrigger value="board"><Columns3 className="size-4" /> Board</TabsTrigger>
            <TabsTrigger value="day"><CalendarDays className="size-4" /> Daily</TabsTrigger>
            <TabsTrigger value="week">Weekly</TabsTrigger>
            <TabsTrigger value="month">Monthly</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button onClick={openNew}><Plus /> New task</Button>
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks…" className="pl-9" aria-label="Search tasks" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
            <option value="all">All priorities</option>
            {PRIORITIES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select value={project} onChange={(e) => setProject(e.target.value)} aria-label="Filter by project">
            <option value="all">All projects</option>
            <option value="none">No project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort tasks">
            <option value="priority">Sort: Priority</option>
            <option value="date">Sort: Deadline</option>
            <option value="status">Sort: Status</option>
            <option value="created">Sort: Newest</option>
          </Select>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant={overdueOnly ? "destructive" : "outline"} onClick={() => setOverdueOnly((v) => !v)}>
            <AlertTriangle /> Overdue only
          </Button>
          {(q || status !== "all" || priority !== "all" || category !== "all" || project !== "all" || overdueOnly) && (
            <Button size="sm" variant="ghost" onClick={() => { setQ(""); setStatus("all"); setPriority("all"); setCategory("all"); setProject("all"); setOverdueOnly(false); }}>
              Clear filters
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground">{filtered.length} task{filtered.length === 1 ? "" : "s"}</span>
        </div>
      </Card>

      {period && (
        <div className="flex items-center justify-between rounded-xl border bg-card px-3 py-2">
          <Button variant="ghost" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous"><ChevronLeft /></Button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{period.title}</span>
            <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => shift(1)} aria-label="Next"><ChevronRight /></Button>
        </div>
      )}

      {view === "board" ? (
        <Board tasks={filtered} projectName={projectName} onEdit={openEdit} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare />}
          title={tasks.length === 0 ? "No tasks yet" : "No tasks match"}
          description={tasks.length === 0 ? "Create your first task to start organizing your work." : "Try changing the filters or the selected period."}
          action={tasks.length === 0 ? <Button onClick={openNew}><Plus /> New task</Button> : undefined}
        />
      ) : (
        <Card className="divide-y overflow-hidden p-0">
          {filtered.map((t) => (
            <div key={t.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
              <input
                type="checkbox" checked={t.status === "completed"} onChange={() => toggle(t)}
                aria-label={`Mark "${t.title}" as ${t.status === "completed" ? "not completed" : "completed"}`}
                className="mt-1 size-4 cursor-pointer accent-[var(--blue)]"
              />
              <button className="min-w-0 flex-1 text-left" onClick={() => openEdit(t)}>
                <p className={cn("truncate text-sm font-medium", t.status === "completed" && "text-muted-foreground line-through")}>{t.title}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge variant={priorityTone[t.priority]}>{label(t.priority)}</Badge>
                  <Badge variant={statusTone[t.status]}>{label(t.status)}</Badge>
                  {t.category && <Badge variant="outline">{t.category}</Badge>}
                  {projectName(t.project_id) && <Badge variant="secondary">{projectName(t.project_id)}</Badge>}
                  {t.due_date && (
                    <span className={cn("text-xs", isOverdue(t) ? "font-medium text-destructive" : "text-muted-foreground")}>
                      {isOverdue(t) ? "Overdue · " : "Due "}{formatDate(t.due_date)}
                    </span>
                  )}
                </div>
              </button>
              <RowMenu onEdit={() => openEdit(t)} onDelete={() => remove(t)} title={t.title} />
            </div>
          ))}
        </Card>
      )}

      <TaskDialog key={editing?.id ?? "new"} open={open} onOpenChange={setOpen} task={editing} projects={projects} categories={categories} />
    </div>
  );
}

function RowMenu({ onEdit, onDelete, title }: { onEdit: () => void; onDelete: () => void; title: string }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Task actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setConfirm(true)} className="text-destructive"><Trash2 /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Delete task?</DialogTitle><DialogDescription>&ldquo;{title}&rdquo; will be permanently deleted.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { setConfirm(false); onDelete(); }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ----------------------------- Kanban board ----------------------------- */

function Board({ tasks, projectName, onEdit }: { tasks: TaskRow[]; projectName: (id: string | null) => string | undefined; onEdit: (t: TaskRow) => void }) {
  const { run } = useRun();
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const build = () => {
    const cols: Record<string, string[]> = { todo: [], in_progress: [], completed: [], on_hold: [] };
    [...tasks].sort((a, b) => a.position - b.position).forEach((t) => cols[t.status]?.push(t.id));
    return cols;
  };
  const [cols, setCols] = useState(build);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => setCols(build()), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));
  const findCol = (id: string) => (id in cols ? id : Object.keys(cols).find((k) => cols[k].includes(id)));

  function onDragStart(e: DragStartEvent) {
    const id = String(e.active.id);
    setActiveId(id);
    setOrigin(findCol(id) ?? null);
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const from = findCol(String(active.id)), to = findCol(String(over.id));
    if (!from || !to || from === to) return;
    setCols((prev) => {
      const overIdx = prev[to].indexOf(String(over.id));
      const idx = overIdx >= 0 ? overIdx : prev[to].length;
      return { ...prev, [from]: prev[from].filter((i) => i !== active.id), [to]: [...prev[to].slice(0, idx), String(active.id), ...prev[to].slice(idx)] };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    const id = String(active.id);
    setActiveId(null);
    const to = findCol(id);
    if (!to) return;
    let next = cols;
    if (over) {
      const overId = String(over.id);
      const oi = cols[to].indexOf(id), ni = cols[to].indexOf(overId);
      if (oi !== -1 && ni !== -1 && oi !== ni) {
        next = { ...cols, [to]: arrayMove(cols[to], oi, ni) };
        setCols(next);
      }
    }
    const changed = new Set([to, origin].filter(Boolean) as string[]);
    run(async () => {
      for (const c of changed) {
        const r = await reorderTasksAction(c, next[c]);
        if (!r.ok) return r;
      }
      return { ok: true as const };
    });
    setOrigin(null);
  }

  const active = activeId ? byId.get(activeId) : null;

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((s) => (
          <Column key={s} status={s} ids={cols[s] ?? []}>
            {(cols[s] ?? []).map((id) => {
              const t = byId.get(id);
              return t ? <SortableCard key={id} task={t} projectName={projectName(t.project_id)} onEdit={onEdit} /> : null;
            })}
          </Column>
        ))}
      </div>
      <DragOverlay>{active ? <CardBody task={active} projectName={projectName(active.project_id)} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({ status, ids, children }: { status: string; ids: string[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const dot: Record<string, string> = { todo: "bg-slate-400", in_progress: "bg-blue", completed: "bg-emerald-500", on_hold: "bg-amber-500" };
  return (
    <div className={cn("flex min-h-48 flex-col rounded-xl border bg-muted/40 p-3 transition-colors", isOver && "border-blue/50 bg-accent/60")}>
      <div className="mb-3 flex items-center gap-2 px-1">
        <span className={cn("size-2 rounded-full", dot[status])} />
        <h3 className="text-sm font-semibold">{label(status)}</h3>
        <span className="ml-auto rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">{ids.length}</span>
      </div>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex flex-1 flex-col gap-2">
          {children}
          {ids.length === 0 && <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">Drop tasks here</p>}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableCard({ task, projectName, onEdit }: { task: TaskRow; projectName?: string; onEdit: (t: TaskRow) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }} {...attributes} {...listeners} onClick={() => onEdit(task)} className="touch-manipulation">
      <CardBody task={task} projectName={projectName} />
    </div>
  );
}

function CardBody({ task, projectName, dragging }: { task: TaskRow; projectName?: string; dragging?: boolean }) {
  return (
    <div className={cn("cursor-grab rounded-lg border bg-card p-3 shadow-xs active:cursor-grabbing", dragging && "rotate-1 shadow-lg ring-2 ring-blue/40")}>
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-medium", task.status === "completed" && "text-muted-foreground line-through")}>{task.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant={priorityTone[task.priority]}>{label(task.priority)}</Badge>
            {task.category && <Badge variant="outline">{task.category}</Badge>}
            {projectName && <Badge variant="secondary">{projectName}</Badge>}
          </div>
          {task.due_date && (
            <p className={cn("mt-2 text-xs", isOverdue(task) ? "font-medium text-destructive" : "text-muted-foreground")}>
              {isOverdue(task) ? "Overdue · " : "Due "}{formatDate(task.due_date)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Task dialog ----------------------------- */

function TaskDialog({ open, onOpenChange, task, projects, categories }: {
  open: boolean; onOpenChange: (v: boolean) => void; task: TaskRow | null; projects: Project[]; categories: string[];
}) {
  const { run, pending } = useRun();
  const [f, setF] = useState({
    title: task?.title ?? "", description: task?.description ?? "", priority: task?.priority ?? "medium", status: task?.status ?? "todo",
    category: task?.category ?? "", start_date: task?.start_date ?? "", due_date: task?.due_date ?? "", project_id: task?.project_id ?? "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(() => saveTaskAction(f, task?.id), { onDone: () => onOpenChange(false) });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "New task"}</DialogTitle>
          <DialogDescription>{task ? "Update the details of this task." : "Add a task to your list."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Title" htmlFor="t-title"><Input id="t-title" value={f.title} onChange={set("title")} required maxLength={200} autoFocus placeholder="What needs to be done?" /></Field>
          <Field label="Description" htmlFor="t-desc"><Textarea id="t-desc" value={f.description} onChange={set("description")} rows={3} placeholder="Add more detail (optional)" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Priority" htmlFor="t-pri">
              <Select id="t-pri" value={f.priority} onChange={set("priority")}>{PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</Select>
            </Field>
            <Field label="Status" htmlFor="t-status">
              <Select id="t-status" value={f.status} onChange={set("status")}>{TASK_STATUSES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</Select>
            </Field>
            <Field label="Start date" htmlFor="t-start"><Input id="t-start" type="date" value={f.start_date} onChange={set("start_date")} /></Field>
            <Field label="Deadline" htmlFor="t-due"><Input id="t-due" type="date" value={f.due_date} onChange={set("due_date")} min={f.start_date || undefined} /></Field>
            <Field label="Category" htmlFor="t-cat">
              <Input id="t-cat" list="task-categories" value={f.category} onChange={set("category")} maxLength={60} placeholder="e.g. Admin, Meetings" />
              <datalist id="task-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Project" htmlFor="t-proj">
              <Select id="t-proj" value={f.project_id} onChange={set("project_id")}>
                <option value="">No project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          </div>
          {task ? <Attachments taskId={task.id} /> : <p className="text-xs text-muted-foreground">Save the task first to add attachments.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{task ? "Save changes" : "Create task"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
