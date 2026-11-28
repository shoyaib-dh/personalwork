"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Database, Download, Eye, FolderPlus, Loader2, Pencil, Plus, Search, Settings2, Trash2, Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteDataCategoryAction, deleteFieldAction, deleteRecordAction, importRecordsAction, saveDataCategoryAction, saveFieldAction, saveRecordAction,
  type ImportResult,
} from "@/lib/actions/data";
import { FIELD_TYPES, type CField, type FieldType } from "@/lib/data-utils";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Cat = { id: string; name: string; description: string | null };
export type DataRecord = { id: string; title: string; data: Record<string, string | number | null>; created_at: string; updated_at: string };

const PAGE = 12;
const OPS = [
  { v: "contains", l: "contains" }, { v: "equals", l: "equals" }, { v: "gt", l: "greater than" }, { v: "lt", l: "less than" }, { v: "empty", l: "is empty" },
];

export function DataClient({ categories, current, fields, records }: { categories: Cat[]; current: Cat | null; fields: CField[]; records: DataRecord[] }) {
  const router = useRouter();
  const { run } = useRun();
  const [catDialog, setCatDialog] = useState<null | { cat: Cat | null }>(null);
  const [recDialog, setRecDialog] = useState<null | { rec: DataRecord | null }>(null);
  const [viewRec, setViewRec] = useState<DataRecord | null>(null);
  const [fieldDialog, setFieldDialog] = useState<null | { field: CField | null }>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [q, setQ] = useState("");
  const [fKey, setFKey] = useState("");
  const [fOp, setFOp] = useState("contains");
  const [fVal, setFVal] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "created", dir: -1 });
  const [page, setPage] = useState(1);

  useEffect(() => { setPage(1); setQ(""); setFKey(""); setFVal(""); }, [current?.id]);
  useEffect(() => setPage(1), [q, fKey, fOp, fVal, sort]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = records.filter((r) => {
      if (needle && !`${r.title} ${Object.values(r.data).join(" ")}`.toLowerCase().includes(needle)) return false;
      if (fKey) {
        const raw = fKey === "__title" ? r.title : r.data[fKey];
        const s = raw === null || raw === undefined ? "" : String(raw).toLowerCase();
        const v = fVal.trim().toLowerCase();
        if (fOp === "empty") return s === "";
        if (!v) return true;
        if (fOp === "contains") return s.includes(v);
        if (fOp === "equals") return s === v;
        const a = Number(raw), b = Number(fVal);
        if (!isNaN(a) && !isNaN(b) && raw !== null && raw !== "") return fOp === "gt" ? a > b : a < b;
        return fOp === "gt" ? s > v : s < v;
      }
      return true;
    });
    return list.sort((a, b) => {
      const get = (r: DataRecord) => (sort.key === "created" ? r.created_at : sort.key === "__title" ? r.title.toLowerCase() : r.data[sort.key] ?? "");
      const x = get(a), y = get(b);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
    });
  }, [records, q, fKey, fOp, fVal, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const shown = fields.slice(0, 4);
  const toggleSort = (key: string) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: 1 }));
  const th = (key: string, text: string) => (
    <th className="px-4 py-2.5 font-medium">
      <button className="flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort(key)}>
        {text}{sort.key === key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  );

  if (categories.length === 0) {
    return (
      <>
        <EmptyState icon={<Database />} title="Create your first data category" description="Categories group similar records, e.g. Clients, Contacts or Inventory. Then add custom fields to each."
          action={<Button onClick={() => setCatDialog({ cat: null })}><FolderPlus /> New category</Button>} />
        <CategoryDialog state={catDialog} onClose={() => setCatDialog(null)} onSaved={(id) => router.push(`/data?c=${id}`)} />
      </>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="space-y-3">
        <Button className="w-full" variant="outline" onClick={() => setCatDialog({ cat: null })}><FolderPlus /> New category</Button>
        <nav className="space-y-0.5" aria-label="Data categories">
          {categories.map((c) => (
            <button key={c.id} onClick={() => router.push(`/data?c=${c.id}`)}
              className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted", c.id === current?.id && "bg-accent font-medium text-accent-foreground")}>
              <Database className="size-4 shrink-0" /><span className="truncate">{c.name}</span>
            </button>
          ))}
        </nav>
      </aside>

      {current && (
        <section className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{current.name}</h2>
              {current.description && <p className="text-sm text-muted-foreground">{current.description}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setCatDialog({ cat: current })}><Pencil /> Rename</Button>
              <ConfirmDialog title="Delete category?" description={`"${current.name}", all its fields and ${records.length} record(s) will be permanently deleted.`}
                onConfirm={() => run(() => deleteDataCategoryAction(current.id), { onDone: () => router.push("/data") })}
                trigger={<Button variant="outline" size="sm"><Trash2 className="text-destructive" /> Delete</Button>} />
            </div>
          </div>

          <Tabs defaultValue="records">
            <TabsList>
              <TabsTrigger value="records">Records ({records.length})</TabsTrigger>
              <TabsTrigger value="fields"><Settings2 className="size-4" /> Fields ({fields.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="records" className="space-y-3">
              <Card className="p-3">
                <div className="grid gap-2 md:grid-cols-[1fr_auto_auto_auto_1fr]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all fields…" className="pl-9" aria-label="Search records" />
                  </div>
                  <Select value={fKey} onChange={(e) => setFKey(e.target.value)} aria-label="Filter field" className="md:w-40">
                    <option value="">Filter by field…</option><option value="__title">Title</option>
                    {fields.map((f) => <option key={f.id} value={f.field_key}>{f.label}</option>)}
                  </Select>
                  <Select value={fOp} onChange={(e) => setFOp(e.target.value)} disabled={!fKey} aria-label="Filter operator" className="md:w-36">{OPS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</Select>
                  <span className="hidden md:block" />
                  <Input value={fVal} onChange={(e) => setFVal(e.target.value)} disabled={!fKey || fOp === "empty"} placeholder="Value" aria-label="Filter value" />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setRecDialog({ rec: null })}><Plus /> Add record</Button>
                  <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}><Upload /> Import</Button>
                  <Button asChild size="sm" variant="outline"><a href={`/api/export/records?category=${current.id}&format=csv`}><Download /> CSV</a></Button>
                  <Button asChild size="sm" variant="outline"><a href={`/api/export/records?category=${current.id}&format=xlsx`}><Download /> Excel</a></Button>
                  <span className="ml-auto text-xs text-muted-foreground">{filtered.length} of {records.length}</span>
                </div>
              </Card>

              {filtered.length === 0 ? (
                <EmptyState icon={<Database />} title={records.length === 0 ? "No records yet" : "No records match"} className="py-12"
                  description={records.length === 0 ? (fields.length === 0 ? "Add custom fields first, then add or import records." : "Add a record or import a CSV/Excel file.") : "Adjust the search or filter."}
                  action={records.length === 0 ? <Button onClick={() => setRecDialog({ rec: null })}><Plus /> Add record</Button> : undefined} />
              ) : (
                <Card className="overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                        <tr>{th("__title", "Title")}{shown.map((f) => th(f.field_key, f.label))}{th("created", "Created")}<th className="w-28" /></tr>
                      </thead>
                      <tbody className="divide-y">
                        {rows.map((r) => (
                          <tr key={r.id} className="hover:bg-muted/30">
                            <td className="max-w-56 truncate px-4 py-2.5 font-medium"><button className="hover:underline" onClick={() => setViewRec(r)}>{r.title}</button></td>
                            {shown.map((f) => <td key={f.id} className="max-w-48 truncate px-4 py-2.5 text-muted-foreground">{display(f, r.data[f.field_key])}</td>)}
                            <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(r.created_at)}</td>
                            <td className="px-2 py-1.5">
                              <div className="flex justify-end">
                                <Button variant="ghost" size="icon-sm" aria-label="View" onClick={() => setViewRec(r)}><Eye /></Button>
                                <Button variant="ghost" size="icon-sm" aria-label="Edit" onClick={() => setRecDialog({ rec: r })}><Pencil /></Button>
                                <ConfirmDialog title="Delete record?" description={`"${r.title}" will be permanently deleted.`} onConfirm={() => run(() => deleteRecordAction(r.id))}
                                  trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete"><Trash2 className="text-destructive" /></Button>} />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pages > 1 && (
                    <div className="flex items-center justify-between border-t px-4 py-2.5 text-sm">
                      <span className="text-muted-foreground">Page {page} of {pages}</span>
                      <div className="flex gap-1">
                        <Button variant="outline" size="icon-sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft /></Button>
                        <Button variant="outline" size="icon-sm" disabled={page === pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight /></Button>
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </TabsContent>

            <TabsContent value="fields" className="space-y-3">
              <Button size="sm" onClick={() => setFieldDialog({ field: null })}><Plus /> Add field</Button>
              {fields.length === 0 ? (
                <EmptyState icon={<Settings2 />} title="No custom fields" description="Fields define the columns of your records: text, number, date, email, phone or dropdown." className="py-10" />
              ) : (
                <Card className="divide-y overflow-hidden p-0">
                  {fields.map((f) => (
                    <div key={f.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{f.label} {f.is_required && <span className="text-destructive">*</span>}</p>
                        {f.field_type === "dropdown" && <p className="truncate text-xs text-muted-foreground">{f.options.join(", ")}</p>}
                      </div>
                      <Badge variant="secondary" className="capitalize">{f.field_type}</Badge>
                      <Button variant="ghost" size="icon-sm" aria-label="Edit field" onClick={() => setFieldDialog({ field: f })}><Pencil /></Button>
                      <ConfirmDialog title="Delete field?" description={`"${f.label}" will be removed from this category. Existing values are no longer shown.`} onConfirm={() => run(() => deleteFieldAction(f.id))}
                        trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete field"><Trash2 className="text-destructive" /></Button>} />
                    </div>
                  ))}
                </Card>
              )}
            </TabsContent>
          </Tabs>

          <RecordDialog key={recDialog?.rec?.id ?? `r-${!!recDialog}`} state={recDialog} onClose={() => setRecDialog(null)} categoryId={current.id} fields={fields} />
          <FieldDialog key={fieldDialog?.field?.id ?? `f-${!!fieldDialog}`} state={fieldDialog} onClose={() => setFieldDialog(null)} categoryId={current.id} />
          <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} categoryId={current.id} />
          <Dialog open={!!viewRec} onOpenChange={(o) => !o && setViewRec(null)}>
            <DialogContent>
              {viewRec && (
                <>
                  <DialogHeader><DialogTitle>{viewRec.title}</DialogTitle><DialogDescription>Added {formatDate(viewRec.created_at)} · Updated {formatDate(viewRec.updated_at)}</DialogDescription></DialogHeader>
                  <dl className="grid gap-3 text-sm">
                    {fields.length === 0 && <p className="text-muted-foreground">This category has no custom fields.</p>}
                    {fields.map((f) => (
                      <div key={f.id} className="flex justify-between gap-4 border-b pb-2"><dt className="text-muted-foreground">{f.label}</dt><dd className="text-right font-medium break-words">{display(f, viewRec.data[f.field_key]) || "—"}</dd></div>
                    ))}
                  </dl>
                  <DialogFooter><Button variant="outline" onClick={() => { setRecDialog({ rec: viewRec }); setViewRec(null); }}><Pencil /> Edit</Button></DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        </section>
      )}

      <CategoryDialog state={catDialog} onClose={() => setCatDialog(null)} onSaved={(id) => router.push(`/data?c=${id}`)} />
    </div>
  );
}

function display(f: CField, v: string | number | null | undefined) {
  if (v === null || v === undefined || v === "") return "";
  return f.field_type === "date" ? formatDate(String(v)) : String(v);
}

function CategoryDialog({ state, onClose, onSaved }: { state: null | { cat: Cat | null }; onClose: () => void; onSaved: (id: string) => void }) {
  const { run, pending } = useRun();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  useEffect(() => { setName(state?.cat?.name ?? ""); setDescription(state?.cat?.description ?? ""); }, [state]);
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{state?.cat ? "Rename category" : "New category"}</DialogTitle><DialogDescription>For example: Clients, Contacts, Inventory.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => saveDataCategoryAction({ name, description }, state?.cat?.id), { onDone: (r) => { onClose(); if (r.data) onSaved(r.data.id); } }); }}>
          <Field label="Name" htmlFor="dc-name"><Input id="dc-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus /></Field>
          <Field label="Description" htmlFor="dc-desc"><Textarea id="dc-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FieldDialog({ state, onClose, categoryId }: { state: null | { field: CField | null }; onClose: () => void; categoryId: string }) {
  const { run, pending } = useRun();
  const fld = state?.field;
  const [label, setLabel] = useState(fld?.label ?? "");
  const [type, setType] = useState<FieldType>(fld?.field_type ?? "text");
  const [options, setOptions] = useState(fld?.options.join("\n") ?? "");
  const [required, setRequired] = useState(fld?.is_required ?? false);
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{fld ? "Edit field" : "Add field"}</DialogTitle><DialogDescription>Fields become the columns of this category.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => saveFieldAction(categoryId, { label, field_type: type, options, is_required: required }, fld?.id), { onDone: onClose }); }}>
          <Field label="Field name" htmlFor="fd-label"><Input id="fd-label" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={60} autoFocus /></Field>
          <Field label="Type" htmlFor="fd-type"><Select id="fd-type" value={type} onChange={(e) => setType(e.target.value as FieldType)}>{FIELD_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}</Select></Field>
          {type === "dropdown" && <Field label="Options" htmlFor="fd-opts" hint="One option per line."><Textarea id="fd-opts" value={options} onChange={(e) => setOptions(e.target.value)} rows={4} /></Field>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--blue)]" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Required field</label>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RecordDialog({ state, onClose, categoryId, fields }: { state: null | { rec: DataRecord | null }; onClose: () => void; categoryId: string; fields: CField[] }) {
  const { run, pending } = useRun();
  const rec = state?.rec;
  const [title, setTitle] = useState(rec?.title ?? "");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.field_key, rec?.data[f.field_key] != null ? String(rec.data[f.field_key]) : ""])));
  const setV = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{rec ? "Edit record" : "Add record"}</DialogTitle><DialogDescription>Fill in the fields for this record.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => saveRecordAction(categoryId, { title, values }, rec?.id), { onDone: onClose }); }}>
          <Field label="Title" htmlFor="rc-title"><Input id="rc-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus /></Field>
          {fields.map((f) => (
            <div key={f.id} className="grid gap-1.5">
              <Label htmlFor={`rc-${f.id}`}>{f.label}{f.is_required && <span className="text-destructive"> *</span>}</Label>
              {f.field_type === "dropdown" ? (
                <Select id={`rc-${f.id}`} value={values[f.field_key] ?? ""} onChange={(e) => setV(f.field_key, e.target.value)} required={f.is_required}>
                  <option value="">Select…</option>{f.options.map((o) => <option key={o}>{o}</option>)}
                </Select>
              ) : (
                <Input id={`rc-${f.id}`} value={values[f.field_key] ?? ""} onChange={(e) => setV(f.field_key, e.target.value)} required={f.is_required}
                  type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : f.field_type === "email" ? "email" : f.field_type === "phone" ? "tel" : "text"} step={f.field_type === "number" ? "any" : undefined} />
              )}
            </div>
          ))}
          {fields.length === 0 && <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">This category has no custom fields yet. Add some in the Fields tab.</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({ open, onClose, categoryId }: { open: boolean; onClose: () => void; categoryId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const r = await importRecordsAction(new FormData(e.currentTarget));
    setBusy(false);
    if (r.ok && r.data) { setResult(r.data); toast.success(r.message); router.refresh(); } else if (!r.ok) toast.error(r.error);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setResult(null); onClose(); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Import records</DialogTitle><DialogDescription>Upload a .csv or .xlsx file. The first row must contain column names. A &ldquo;Title&rdquo; column is used as the record title.</DialogDescription></DialogHeader>
        {result ? (
          <div className="grid gap-3 text-sm">
            <p><b>{result.imported}</b> imported, <b>{result.skipped}</b> skipped.</p>
            {result.createdFields.length > 0 && <p className="text-muted-foreground">New fields created: {result.createdFields.join(", ")}</p>}
            {result.errors.length > 0 && <ul className="list-disc rounded-lg bg-muted p-3 pl-6 text-xs">{result.errors.map((x) => <li key={x}>{x}</li>)}</ul>}
            <DialogFooter><Button onClick={() => { setResult(null); onClose(); }}>Done</Button></DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <input type="hidden" name="category_id" value={categoryId} />
            <Input type="file" name="file" accept=".csv,.xlsx,text/csv" required aria-label="File" />
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="create_missing" defaultChecked className="mt-0.5 size-4 accent-[var(--blue)]" /> Create text fields for columns that do not exist yet</label>
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Import</Button></DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
