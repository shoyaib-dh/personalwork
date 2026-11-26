"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek,
  subDays, subMonths, subWeeks,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/misc";
import { EventDialog, type EventRow } from "./event-dialog";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type TaskDue = { id: string; title: string; due_date: string; status: string };
type Item =
  | { kind: "event"; id: string; title: string; color: string; time: string; done: boolean; event: EventRow }
  | { kind: "task"; id: string; title: string; done: boolean };

const WEEK = { weekStartsOn: 6 as const };
const WEEKDAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

export function CalendarClient({ events, tasks, projects }: { events: EventRow[]; tasks: TaskDue[]; projects: { id: string; name: string }[] }) {
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [open, setOpen] = useState(false);
  const [defaultDate, setDefaultDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const itemsByDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    const push = (k: string, i: Item) => map.set(k, [...(map.get(k) ?? []), i]);
    for (const e of events) {
      push(format(new Date(e.start_at), "yyyy-MM-dd"), {
        kind: "event", id: e.id, title: e.title, color: e.color, done: e.is_completed, event: e,
        time: e.all_day ? "All day" : formatTime(e.start_at),
      });
    }
    for (const t of tasks) push(t.due_date, { kind: "task", id: t.id, title: t.title, done: t.status === "completed" });
    map.forEach((v) => v.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "event" ? -1 : 1)));
    return map;
  }, [events, tasks]);

  const days = useMemo(() => {
    if (view === "month") return eachDayOfInterval({ start: startOfWeek(startOfMonth(cursor), WEEK), end: endOfWeek(endOfMonth(cursor), WEEK) });
    if (view === "week") return eachDayOfInterval({ start: startOfWeek(cursor, WEEK), end: endOfWeek(cursor, WEEK) });
    return [cursor];
  }, [view, cursor]);

  const title = view === "month" ? format(cursor, "MMMM yyyy") : view === "week" ? `${format(days[0], "dd MMM")} – ${format(days[6], "dd MMM yyyy")}` : format(cursor, "EEEE, dd MMM yyyy");
  const shift = (d: 1 | -1) => setCursor((c) => (view === "month" ? (d > 0 ? addMonths(c, 1) : subMonths(c, 1)) : view === "week" ? (d > 0 ? addWeeks(c, 1) : subWeeks(c, 1)) : d > 0 ? addDays(c, 1) : subDays(c, 1)));

  function openNew(date: Date) { setEditing(null); setDefaultDate(format(date, "yyyy-MM-dd")); setOpen(true); }
  function openEdit(e: EventRow) { setEditing(e); setOpen(true); }

  const chip = (i: Item) =>
    i.kind === "event" ? (
      <button key={`e-${i.id}`} onClick={(ev) => { ev.stopPropagation(); openEdit(i.event); }}
        className={cn("flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium hover:brightness-95", i.done && "line-through opacity-60")}
        style={{ background: `${i.color}22`, color: i.color }}>
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: i.color }} />
        <span className="truncate">{i.time !== "All day" && view === "month" ? `${i.time} ` : ""}{i.title}</span>
      </button>
    ) : (
      <Link key={`t-${i.id}`} href="/tasks" onClick={(ev) => ev.stopPropagation()}
        className={cn("flex w-full items-center gap-1.5 truncate rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-accent", i.done && "line-through opacity-60")}>
        <span className="shrink-0">☑</span><span className="truncate">{i.title}</span>
      </Link>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous"><ChevronLeft /></Button>
          <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Next"><ChevronRight /></Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
          <h2 className="ml-2 text-lg font-semibold">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
            <TabsList><TabsTrigger value="month">Month</TabsTrigger><TabsTrigger value="week">Week</TabsTrigger><TabsTrigger value="day">Day</TabsTrigger></TabsList>
          </Tabs>
          <Button onClick={() => openNew(cursor)}><Plus /> Event</Button>
        </div>
      </div>

      {view === "day" ? (
        <div className="space-y-2 rounded-xl border bg-card p-4">
          {(itemsByDay.get(format(cursor, "yyyy-MM-dd")) ?? []).length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nothing on this day.</p>
          ) : (itemsByDay.get(format(cursor, "yyyy-MM-dd")) ?? []).map((i) => (
            <div key={`${i.kind}-${i.id}`} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">{i.kind === "event" ? i.time : "Task due"}</span>
              <div className="flex-1">{chip(i)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const items = itemsByDay.get(format(d, "yyyy-MM-dd")) ?? [];
              const max = view === "month" ? 3 : 12;
              return (
                <div key={d.toISOString()} onClick={() => openNew(d)} role="button" tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && openNew(d)}
                  className={cn("cursor-pointer border-r border-b p-1.5 transition-colors last:border-r-0 hover:bg-muted/40", view === "month" ? "min-h-24 sm:min-h-28" : "min-h-64", view === "month" && !isSameMonth(d, cursor) && "bg-muted/30 text-muted-foreground")}>
                  <div className={cn("mb-1 flex size-6 items-center justify-center rounded-full text-xs font-medium", isSameDay(d, new Date()) && "bg-blue text-white")}>{format(d, "d")}</div>
                  <div className="space-y-0.5">
                    {items.slice(0, max).map(chip)}
                    {items.length > max && <p className="px-1 text-[11px] text-muted-foreground">+{items.length - max} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <EventDialog key={editing?.id ?? `new-${defaultDate}-${open}`} open={open} onOpenChange={setOpen} event={editing} defaultDate={defaultDate} projects={projects} />
    </div>
  );
}
