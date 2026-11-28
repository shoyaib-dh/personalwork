import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { requireAdmin } from "@/lib/auth/guard";
import { db } from "@/lib/supabase";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatInTz } from "@/lib/time";

export const metadata: Metadata = { title: "Activity History" };
export const dynamic = "force-dynamic";

const PAGE = 30;
const TYPES = [
  ["all", "All"], ["task", "Tasks"], ["project", "Projects"], ["note", "Notes"], ["record", "Records"], ["transaction", "Finance"], ["file", "Files"], ["event", "Planner"], ["system", "System"],
] as const;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string; type?: string }> }) {
  const sp = await searchParams;
  const admin = await requireAdmin();
  const page = Math.max(1, Number(sp.page) || 1);
  const type = TYPES.some(([k]) => k === sp.type) ? (sp.type as string) : "all";

  let q = db().from("activity_logs").select("id, action, entity_type, description, created_at", { count: "exact" })
    .eq("admin_id", admin.id).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (type !== "all") q = q.eq("entity_type", type);
  const { data, count } = await q;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  const groups = new Map<string, typeof data>();
  (data ?? []).forEach((a) => {
    const key = formatInTz(a.created_at, { year: "numeric", month: "2-digit", day: "2-digit" });
    groups.set(key, [...(groups.get(key) ?? []), a]);
  });

  const href = (p: number, t = type) => `/activity?${new URLSearchParams({ ...(t !== "all" ? { type: t } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Activity History" description="An automatic log of everything that happens in your workspace." />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {TYPES.map(([k, l]) => (
          <Button key={k} asChild size="sm" variant={type === k ? "default" : "outline"}><Link href={href(1, k)}>{l}</Link></Button>
        ))}
      </div>
      {!data?.length ? (
        <EmptyState icon={<History />} title="No activity yet" description="Actions like creating tasks, notes and transactions will be logged here automatically." />
      ) : (
        <div className="space-y-6">
          {Array.from(groups).map(([day, items]) => (
            <div key={day}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{formatDate(items![0].created_at, admin.preferences.date_format)}</h2>
              <Card className="divide-y overflow-hidden p-0">
                {items!.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue" />
                    <p className="min-w-0 flex-1 text-sm">{a.description}</p>
                    <Badge variant="secondary" className="hidden capitalize sm:inline-flex">{a.entity_type}</Badge>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(a.created_at).split(", ").pop()}</span>
                  </div>
                ))}
              </Card>
            </div>
          ))}
          {pages > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Page {page} of {pages} · {count} entries</span>
              <div className="flex gap-1">
                <Button asChild variant="outline" size="icon-sm" aria-disabled={page === 1} className={page === 1 ? "pointer-events-none opacity-50" : ""}><Link href={href(page - 1)} aria-label="Previous page"><ChevronLeft /></Link></Button>
                <Button asChild variant="outline" size="icon-sm" aria-disabled={page >= pages} className={page >= pages ? "pointer-events-none opacity-50" : ""}><Link href={href(page + 1)} aria-label="Next page"><ChevronRight /></Link></Button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
