"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { addDays, format, isSameDay, subDays } from "date-fns";
import { CalendarClock, Bell, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteEventAction, toggleEventAction } from "@/lib/actions/events";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";
import { EventDialog, type EventRow } from "./event-dialog";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PlannerClient({ events, projects }: { events: EventRow[]; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { run } = useRun();
  const [day, setDay] = useState(() => new Date());
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1") { setEditing(null); setOpen(true); router.replace("/planner"); }
  }, [params, router]);

  const dayEvents = useMemo(() => {
    const s = new Date(`${format(day, "yyyy-MM-dd")}T00:00:00`).getTime();
    const e = s + 86_400_000;
    return events
      .filter((ev) => new Date(ev.start_at).getTime() < e && new Date(ev.end_at).getTime() >= s)
      .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start_at.localeCompare(b.start_at));
  }, [events, day]);

  const upcoming = useMemo(() => {
    const now = Date.now();
    return events.filter((e) => !e.is_completed && new Date(e.end_at).getTime() >= now).sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 6);
  }, [events]);

  const done = dayEvents.filter((e) => e.is_completed).length;
  const pct = dayEvents.length ? Math.round((done / dayEvents.length) * 100) : 0;
  const openNew = () => { setEditing(null); setOpen(true); };
  const openEdit = (e: EventRow) => { setEditing(e); setOpen(true); };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="flex items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
          <Button variant="ghost" size="icon-sm" onClick={() => setDay((d) => subDays(d, 1))} aria-label="Previous day"><ChevronLeft /></Button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{format(day, "EEEE, dd MMM yyyy")}</span>
            {!isSameDay(day, new Date()) && <Button variant="outline" size="sm" onClick={() => setDay(new Date())}>Today</Button>}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => setDay((d) => addDays(d, 1))} aria-label="Next day"><ChevronRight /></Button>
        </div>

        {dayEvents.length === 0 ? (
          <EmptyState icon={<CalendarClock />} title="Nothing scheduled" description="Plan your day by scheduling activities with start and end times."
            action={<Button onClick={openNew}><Plus /> Schedule activity</Button>} />
        ) : (
          <div className="space-y-2">
            {dayEvents.map((ev) => (
              <Card key={ev.id} className={cn("flex items-stretch gap-0 overflow-hidden p-0", ev.is_completed && "opacity-60")}>
                <div className="w-1.5 shrink-0" style={{ background: ev.color }} />
                <div className="flex flex-1 items-start gap-3 p-3.5">
                  <input type="checkbox" checked={ev.is_completed} className="mt-1 size-4 accent-[var(--blue)]" aria-label={`Mark "${ev.title}" as done`}
                    onChange={(e) => run(() => toggleEventAction(ev.id, e.target.checked))} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => openEdit(ev)}>
                    <p className={cn("text-sm font-medium", ev.is_completed && "line-through")}>{ev.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {ev.all_day ? "All day" : `${formatTime(ev.start_at)} – ${formatTime(ev.end_at)}`}
                      {ev.reminder_minutes != null && <span className="ml-2 inline-flex items-center gap-1"><Bell className="size-3" />{ev.reminder_minutes === 0 ? "At start" : `${ev.reminder_minutes} min before`}</span>}
                    </p>
                    {ev.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{ev.description}</p>}
                  </button>
                  <Button variant="ghost" size="icon-sm" onClick={() => openEdit(ev)} aria-label="Edit"><Pencil /></Button>
                  <ConfirmDialog title="Delete activity?" description={`"${ev.title}" will be removed from your schedule.`} onConfirm={() => run(() => deleteEventAction(ev.id))}
                    trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete"><Trash2 className="text-destructive" /></Button>} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <Button className="w-full" onClick={openNew}><Plus /> Schedule activity</Button>
        <Card>
          <CardHeader><CardTitle>Day progress</CardTitle><CardDescription>{done} of {dayEvents.length} activities completed</CardDescription></CardHeader>
          <CardContent><Progress value={pct} /><p className="mt-2 text-right text-xs text-muted-foreground">{pct}%</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Upcoming events</CardTitle></CardHeader>
          <CardContent>
            {upcoming.length === 0 ? <p className="text-sm text-muted-foreground">No upcoming events.</p> : (
              <ul className="space-y-3">
                {upcoming.map((e) => (
                  <li key={e.id}>
                    <button className="flex w-full items-start gap-2.5 text-left" onClick={() => openEdit(e)}>
                      <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: e.color }} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{e.title}</span>
                        <span className="block text-xs text-muted-foreground">{formatDate(e.start_at)}{e.all_day ? "" : ` · ${formatTime(e.start_at)}`}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <EventDialog key={editing?.id ?? `new-${format(day, "yyyy-MM-dd")}`} open={open} onOpenChange={setOpen} event={editing} defaultDate={format(day, "yyyy-MM-dd")} projects={projects} />
    </div>
  );
}
