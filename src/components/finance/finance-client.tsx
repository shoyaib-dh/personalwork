"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight, Download, Loader2, Pencil, Plus, Scale, Search, Trash2, Wallet } from "lucide-react";
import { deleteTransactionAction, saveTransactionAction } from "@/lib/actions/finance";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, StatCard } from "@/components/page-header";
import { DonutChart, IncomeExpenseChart } from "@/components/charts/charts";
import { currencySymbol, formatDate, formatMoney, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Tx = { id: string; type: "income" | "expense"; amount: number; category: string; payment_method: string; description: string | null; transaction_date: string };

const METHODS = ["Cash", "Bank Transfer", "bKash", "Nagad", "Rocket", "Card", "Cheque", "Other"];
const PAGE = 15;

export function FinanceClient({ transactions, currency }: { transactions: Tx[]; currency: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { run } = useRun();
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [open, setOpen] = useState(false);
  const sym = currencySymbol(currency);

  useEffect(() => {
    if (params.get("new") === "1") { setEditing(null); setOpen(true); router.replace("/finance"); }
  }, [params, router]);

  const categories = useMemo(() => Array.from(new Set(transactions.map((t) => t.category))).sort(), [transactions]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return transactions.filter((t) =>
      (type === "all" || t.type === type) && (category === "all" || t.category === category) && (method === "all" || t.payment_method === method) &&
      (!from || t.transaction_date >= from) && (!to || t.transaction_date <= to) &&
      (!needle || `${t.category} ${t.description ?? ""} ${t.payment_method}`.toLowerCase().includes(needle)),
    );
  }, [transactions, q, type, category, method, from, to]);
  useEffect(() => setPage(1), [q, type, category, method, from, to]);

  const sum = (list: Tx[], t: "income" | "expense") => list.filter((x) => x.type === t).reduce((s, x) => s + x.amount, 0);
  const income = sum(filtered, "income"), expense = sum(filtered, "expense");
  const totalBalance = sum(transactions, "income") - sum(transactions, "expense");
  const monthKey = todayISO().slice(0, 7);
  const thisMonth = transactions.filter((t) => t.transaction_date.startsWith(monthKey));

  const monthly = useMemo(() => {
    const [y, m] = todayISO().split("-").map(Number);
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 - (5 - i), 1));
      const key = d.toISOString().slice(0, 7);
      const rows = transactions.filter((t) => t.transaction_date.startsWith(key));
      return { month: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }), income: sum(rows, "income"), expense: sum(rows, "expense") };
    });
  }, [transactions]); // eslint-disable-line react-hooks/exhaustive-deps

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    filtered.filter((t) => t.type === "expense").forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount));
    return Array.from(map, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filtered]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice((page - 1) * PAGE, page * PAGE);

  const exportHref = (format: "csv" | "xlsx") => {
    const p = new URLSearchParams({ format });
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (type !== "all") p.set("type", type);
    if (category !== "all") p.set("category", category);
    if (method !== "all") p.set("method", method);
    return `/api/export/finance?${p}`;
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total balance" value={formatMoney(totalBalance, currency)} icon={<Wallet />} tone={totalBalance >= 0 ? "blue" : "red"} hint="All time" />
        <StatCard label="Income this month" value={formatMoney(sum(thisMonth, "income"), currency)} icon={<ArrowUpCircle />} tone="green" />
        <StatCard label="Expenses this month" value={formatMoney(sum(thisMonth, "expense"), currency)} icon={<ArrowDownCircle />} tone="amber" />
        <StatCard label="Net this month" value={formatMoney(sum(thisMonth, "income") - sum(thisMonth, "expense"), currency)} icon={<Scale />} tone="slate" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Income vs expenses</CardTitle><CardDescription>Last 6 months</CardDescription></CardHeader>
          <CardContent><div className="h-64"><IncomeExpenseChart data={monthly} currency={sym} /></div></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Expenses by category</CardTitle><CardDescription>Based on current filters</CardDescription></CardHeader>
          <CardContent><div className="h-64"><DonutChart data={byCategory} valueFormatter={(v) => formatMoney(v, currency)} /></div></CardContent>
        </Card>
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search transactions…" className="pl-9" aria-label="Search transactions" />
          </div>
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type"><option value="all">Income & expense</option><option value="income">Income only</option><option value="expense">Expense only</option></Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"><option value="all">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</Select>
          <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method"><option value="all">All methods</option>{METHODS.map((c) => <option key={c}>{c}</option>)}</Select>
          <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Add transaction</Button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">From <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-40" /></label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">To <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-40" /></label>
          {(from || to || q || type !== "all" || category !== "all" || method !== "all") && (
            <Button size="sm" variant="ghost" onClick={() => { setFrom(""); setTo(""); setQ(""); setType("all"); setCategory("all"); setMethod("all"); }}>Clear</Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button asChild size="sm" variant="outline"><a href={exportHref("csv")}><Download /> CSV</a></Button>
            <Button asChild size="sm" variant="outline"><a href={exportHref("xlsx")}><Download /> Excel</a></Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t pt-3 text-sm">
          <span>Income: <b className="text-emerald-600">{formatMoney(income, currency)}</b></span>
          <span>Expenses: <b className="text-red-600">{formatMoney(expense, currency)}</b></span>
          <span>Net: <b>{formatMoney(income - expense, currency)}</b></span>
          <span className="ml-auto text-muted-foreground">{filtered.length} transaction{filtered.length === 1 ? "" : "s"}</span>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={<Wallet />} title={transactions.length === 0 ? "No transactions yet" : "No transactions match"}
          description={transactions.length === 0 ? "Record your first income or expense to see summaries and charts." : "Adjust the filters to see more."}
          action={transactions.length === 0 ? <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Add transaction</Button> : undefined} />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <tr><th className="px-4 py-2.5 font-medium">Date</th><th className="px-4 py-2.5 font-medium">Category</th><th className="px-4 py-2.5 font-medium">Description</th><th className="px-4 py-2.5 font-medium">Method</th><th className="px-4 py-2.5 text-right font-medium">Amount</th><th className="w-20" /></tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.transaction_date)}</td>
                    <td className="px-4 py-2.5"><Badge variant={t.type === "income" ? "success" : "secondary"}>{t.category}</Badge></td>
                    <td className="max-w-xs truncate px-4 py-2.5 text-muted-foreground">{t.description || "—"}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{t.payment_method}</td>
                    <td className={cn("px-4 py-2.5 text-right font-medium whitespace-nowrap tabular-nums", t.type === "income" ? "text-emerald-600" : "text-red-600")}>
                      {t.type === "income" ? "+" : "−"}{formatMoney(t.amount, currency)}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon-sm" aria-label="Edit" onClick={() => { setEditing(t); setOpen(true); }}><Pencil /></Button>
                        <ConfirmDialog title="Delete transaction?" description={`${t.category} · ${formatMoney(t.amount, currency)} will be removed.`} onConfirm={() => run(() => deleteTransactionAction(t.id))}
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

      <TxDialog key={editing?.id ?? `new-${open}`} open={open} onOpenChange={setOpen} tx={editing} categories={categories} currency={currency} />
    </div>
  );
}

function TxDialog({ open, onOpenChange, tx, categories, currency }: { open: boolean; onOpenChange: (v: boolean) => void; tx: Tx | null; categories: string[]; currency: string }) {
  const { run, pending } = useRun();
  const [f, setF] = useState({
    type: tx?.type ?? "expense", amount: tx ? String(tx.amount) : "", category: tx?.category ?? "", payment_method: tx?.payment_method ?? "Cash",
    description: tx?.description ?? "", transaction_date: tx?.transaction_date ?? todayISO(),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{tx ? "Edit transaction" : "Add transaction"}</DialogTitle><DialogDescription>Amounts are in {currency} ({currencySymbol(currency)}).</DialogDescription></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); run(() => saveTransactionAction(f, tx?.id), { onDone: () => onOpenChange(false) }); }} className="grid gap-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Transaction type">
            {(["expense", "income"] as const).map((t) => (
              <button type="button" key={t} role="radio" aria-checked={f.type === t} onClick={() => setF((s) => ({ ...s, type: t }))}
                className={cn("rounded-md py-1.5 text-sm font-medium capitalize transition", f.type === t ? (t === "income" ? "bg-emerald-600 text-white shadow" : "bg-card shadow") : "text-muted-foreground")}>{t}</button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount" htmlFor="x-amt"><Input id="x-amt" type="number" min="0.01" step="0.01" value={f.amount} onChange={set("amount")} required autoFocus /></Field>
            <Field label="Date" htmlFor="x-date"><Input id="x-date" type="date" value={f.transaction_date} onChange={set("transaction_date")} required /></Field>
            <Field label="Category" htmlFor="x-cat">
              <Input id="x-cat" list="tx-cats" value={f.category} onChange={set("category")} required maxLength={60} placeholder="e.g. Salary, Rent, Travel" />
              <datalist id="tx-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Payment method" htmlFor="x-method"><Select id="x-method" value={f.payment_method} onChange={set("payment_method")}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          </div>
          <Field label="Description" htmlFor="x-desc"><Textarea id="x-desc" value={f.description} onChange={set("description")} rows={2} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{tx ? "Save changes" : "Save transaction"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
