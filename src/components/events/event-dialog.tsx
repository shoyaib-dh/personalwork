"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { saveEventAction } from "@/lib/actions/events";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type EventRow = {
  id: string; title: string; description: string | null; start_at: string; end_at: string; all_day: boolean;
  reminder_minutes: number | null; is_completed: boolean; color: string; project_id: string | null;
};

export const EVENT_COLORS = ["#3b82f6", "#0ea5e9", "#22c55e", "#f59e0b", "#a855f7", "#ef4444", "#14b8a6", "#64748b"];

const REMINDERS = [
  { v: "", l: "No reminder" }, { v: "0", l: "At start time" }, { v: "5", l: "5 minutes before" }, { v: "15", l: "15 minutes before" },
  { v: "30", l: "30 minutes before" }, { v: "60", l: "1 hour before" }, { v: "1440", l: "1 day before" },
];

export function EventDialog({ open, onOpenChange, event, defaultDate, projects }: {
  open: boolean; onOpenChange: (v: boolean) => void; event: EventRow | null; defaultDate: string; projects: { id: string; name: string }[];
}) {
  const { run, pending } = useRun();
  const s = event ? new Date(event.start_at) : null;
  const e = event ? new Date(event.end_at) : null;
  const [f, setF] = useState({
    title: event?.title ?? "", description: event?.description ?? "",
    date: s ? format(s, "yyyy-MM-dd") : defaultDate,
    start: s ? format(s, "HH:mm") : "09:00", end: e ? format(e, "HH:mm") : "10:00",
    all_day: event?.all_day ?? false,
    reminder: event?.reminder_minutes != null ? String(event.reminder_minutes) : "",
    color: event?.color ?? EVENT_COLORS[0], project_id: event?.project_id ?? "",
  });
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: ev.target.value }));

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const start = f.all_day ? new Date(`${f.date}T00:00`) : new Date(`${f.date}T${f.start}`);
    const end = f.all_day ? new Date(`${f.date}T23:59`) : new Date(`${f.date}T${f.end}`);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
    run(
      () => saveEventAction({
        title: f.title, description: f.description, start_at: start.toISOString(), end_at: end.toISOString(), all_day: f.all_day,
        reminder_minutes: f.reminder, color: f.color, project_id: f.project_id,
      }, event?.id),
      { onDone: () => onOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{event ? "Edit activity" : "Schedule activity"}</DialogTitle>
          <DialogDescription>Set the time, an optional reminder and a colour.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Title" htmlFor="e-title"><Input id="e-title" value={f.title} onChange={set("title")} required maxLength={200} autoFocus placeholder="e.g. Client meeting" /></Field>
          <Field label="Description" htmlFor="e-desc"><Textarea id="e-desc" value={f.description} onChange={set("description")} rows={2} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Date" htmlFor="e-date" className="sm:col-span-1"><Input id="e-date" type="date" value={f.date} onChange={set("date")} required /></Field>
            <Field label="Start" htmlFor="e-start"><Input id="e-start" type="time" value={f.start} onChange={set("start")} disabled={f.all_day} required={!f.all_day} /></Field>
            <Field label="End" htmlFor="e-end"><Input id="e-end" type="time" value={f.end} onChange={set("end")} disabled={f.all_day} required={!f.all_day} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--blue)]" checked={f.all_day} onChange={(ev) => setF((x) => ({ ...x, all_day: ev.target.checked }))} /> All-day activity
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reminder" htmlFor="e-rem">
              <Select id="e-rem" value={f.reminder} onChange={set("reminder")}>{REMINDERS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</Select>
            </Field>
            <Field label="Project" htmlFor="e-proj">
              <Select id="e-proj" value={f.project_id} onChange={set("project_id")}>
                <option value="">No project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Colour</span>
            <div className="flex flex-wrap gap-2">
              {EVENT_COLORS.map((c) => (
                <button type="button" key={c} aria-label={`Colour ${c}`} onClick={() => setF((x) => ({ ...x, color: c }))}
                  className={cn("size-7 rounded-full border-2 transition", f.color === c ? "scale-110 border-foreground" : "border-transparent")} style={{ background: c }} />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{event ? "Save changes" : "Schedule"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
