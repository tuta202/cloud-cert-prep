import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { reportLabel } from "@/lib/reports";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";
import { cn } from "@/lib/cn";

type Row = {
  question_id: string;
  exam_code: string;
  exam_title: string;
  number: number;
  report_count: number;
  categories: string[];
  last_reported_at: string;
  changed: boolean;
};

type SearchParams = Promise<{ status?: string; closed?: string }>;

const tab = "rounded-lg px-3 py-1.5 text-meta font-medium transition-colors";

async function Reports({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  await requireAdmin();
  const { status, closed } = await searchParams;
  const view = status === "closed" ? "closed" : "open";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_reported_questions", { p_status: view });
  if (error) return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">Could not load reports.</p>;
  const rows = (data ?? []) as Row[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={view === "open" ? "Questions that learners reported. Open one to see the solution and the reports." : "Questions whose reports were resolved or dismissed."}
      />

      {closed && (
        <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">
          {closed === "dismissed" ? "Reports dismissed." : "Reports marked as resolved."}
        </p>
      )}

      <nav aria-label="Report status" className="flex gap-1">
        <Link href="/admin/reports" aria-current={view === "open" ? "page" : undefined} className={cn(tab, view === "open" ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
          Open
        </Link>
        <Link href="/admin/reports?status=closed" aria-current={view === "closed" ? "page" : undefined} className={cn(tab, view === "closed" ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
          Closed
        </Link>
      </nav>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-meta text-fg-muted">{view === "open" ? "No open reports." : "Nothing closed yet."}</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {rows.map((r) => (
              <li key={r.question_id}>
                <Link href={`/admin/reports/${r.question_id}`} className="grid gap-1.5 px-4 py-3 transition-colors hover:bg-surface-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-meta font-semibold">
                      {r.exam_code} <span className="font-normal text-fg-muted">· question #{r.number}</span>
                    </p>
                    <p className="flex flex-wrap gap-1.5">
                      {r.categories.map((c) => (
                        <Badge key={c}>{reportLabel(c)}</Badge>
                      ))}
                      {r.changed && <Badge tone="info">Edited since reported</Badge>}
                    </p>
                  </div>
                  <p className="flex items-center gap-3 text-meta text-fg-muted sm:justify-end">
                    <span className="tabular-nums">
                      {r.report_count} {r.report_count === 1 ? "report" : "reports"}
                    </span>
                    <LocalDateTime iso={r.last_reported_at} />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function ReportsPage(props: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Reports" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <Reports {...props} />
    </Suspense>
  );
}
