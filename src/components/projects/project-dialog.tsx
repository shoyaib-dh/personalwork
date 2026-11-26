"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { saveProjectAction } from "@/lib/actions/projects";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { label, PRIORITIES, PROJECT_STATUSES } from "@/lib/format";

export type ProjectRow = {
  id: string; name: string; description: string | null; status: string; priority: string; progress: number; budget: number;
  start_date: string | null; deadline: string | null; created_at: string;
};

export function ProjectDialog({ open, onOpenChange, project, onSaved }: {
  open: boolean; onOpenChange: (v: boolean) => void; project: ProjectRow | null; onSaved?: (id: string) => void;
}) {
  const { run, pending } = useRun();
  const [f, setF] = useState({
    name: project?.name ?? "", description: project?.description ?? "", status: project?.status ?? "planning", priority: project?.priority ?? "medium",
    progress: String(project?.progress ?? 0), budget: String(project?.budget ?? 0), start_date: project?.start_date ?? "", deadline: project?.deadline ?? "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>Track scope, schedule, budget and progress.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); run(() => saveProjectAction(f, project?.id), { onDone: (r) => { onOpenChange(false); if (r.data) onSaved?.(r.data.id); } }); }} className="grid gap-4">
          <Field label="Project name" htmlFor="p-name"><Input id="p-name" value={f.name} onChange={set("name")} required maxLength={150} autoFocus /></Field>
          <Field label="Description" htmlFor="p-desc"><Textarea id="p-desc" value={f.description} onChange={set("description")} rows={3} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" htmlFor="p-status"><Select id="p-status" value={f.status} onChange={set("status")}>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
            <Field label="Priority" htmlFor="p-pri"><Select id="p-pri" value={f.priority} onChange={set("priority")}>{PRIORITIES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
            <Field label="Start date" htmlFor="p-start"><Input id="p-start" type="date" value={f.start_date} onChange={set("start_date")} /></Field>
            <Field label="Deadline" htmlFor="p-dead"><Input id="p-dead" type="date" value={f.deadline} onChange={set("deadline")} min={f.start_date || undefined} /></Field>
            <Field label="Progress (%)" htmlFor="p-prog"><Input id="p-prog" type="number" min={0} max={100} step={1} value={f.progress} onChange={set("progress")} /></Field>
            <Field label="Budget" htmlFor="p-budget"><Input id="p-budget" type="number" min={0} step="0.01" value={f.budget} onChange={set("budget")} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{project ? "Save changes" : "Create project"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
