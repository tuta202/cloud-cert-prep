import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { reportLabel } from "@/lib/reports";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";
import { MarkReportsSeen } from "@/components/mark-reports-seen";
import { NewMark } from "@/components/new-mark";

export const metadata = { title: "My reports" };

type Row = {
  id: string;
  exam_code: string;
  exam_title: string;
  number: number;
  category: string;
  message: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  resolved_at: string | null;
  admin_note: string;
  is_new: boolean;
};

const STATUS = {
  open: { tone: "warning", label: "Waiting for review" },
  resolved: { tone: "success", label: "Reviewed: fixed or confirmed correct" },
  dismissed: { tone: "neutral", label: "Reviewed: no change made" },
} as const;

async function MyReports() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_reports", { p_limit: 100 });
  if (error) return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">Could not load your reports. Please try again.</p>;
  const rows = (Array.isArray(data) ? data : []) as Row[];
  const fresh = rows.some((r) => r.is_new);

  return (
    <div className="space-y-6">
      <PageHeader title="My reports" description="Questions you reported, and what the reviewer did about them." />
      <MarkReportsSeen when={fresh} />

      {rows.length === 0 ? (
        <Card className="p-8 text-center text-meta text-fg-muted">
          You have not reported anything. If a question looks wrong, use the Report button while you practise.
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-border-subtle">
            {rows.map((r) => (
              <li key={r.id} className="space-y-1.5 px-4 py-3 text-meta sm:px-5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">
                    {r.exam_code} <span className="font-normal text-fg-muted">· question #{r.number}</span>
                  </span>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                  <NewMark isNew={r.is_new} />
                </p>
                <p className="text-fg-muted">{reportLabel(r.category)}</p>
                {r.message && <p className="whitespace-pre-wrap break-words">{r.message}</p>}
                {r.admin_note && (
                  <p className="rounded-lg bg-surface-2 p-2.5">
                    <span className="font-medium">Reviewer&apos;s note: </span>
                    <span className="whitespace-pre-wrap break-words">{r.admin_note}</span>
                  </p>
                )}
                <p className="text-label text-fg-muted">
                  Sent <LocalDateTime iso={r.created_at} />
                  {r.resolved_at && <> · reviewed <LocalDateTime iso={r.resolved_at} /></>}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function MyReportsPage() {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="My reports" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <MyReports />
    </Suspense>
  );
}
