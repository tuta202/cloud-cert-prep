import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { isUuid } from "@/lib/admin-guard";
import { describeAnswers, parseGroups, valueOfRow } from "@/lib/grouped";
import { REPORT_MESSAGE_MAX, reportLabel } from "@/lib/reports";
import { letter } from "@/types/db";
import { Markdown } from "@/components/markdown";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash-message";
import { Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";
import { closeReports } from "./actions";

export const metadata = { title: "Report" };

type Question = {
  id: string;
  exam_code: string;
  exam_title: string;
  number: number;
  source_id: string;
  question_text: string;
  options: string[];
  correct_answers: string[];
  explanation: string | null;
  is_active: boolean;
  needs_review: boolean;
};

type Report = {
  id: string;
  category: string;
  message: string;
  status: "open" | "resolved" | "dismissed";
  mode: string | null;
  selected: string[];
  created_at: string;
  updated_at: string;
  reporter_email: string | null;
  content_changed: boolean;
  admin_note: string;
  resolved_at: string | null;
};

const STATUS_TONE = { open: "warning", resolved: "success", dismissed: "neutral" } as const;

function Solution({ q }: { q: Question }) {
  const groups = parseGroups(q.options);
  if (groups) {
    return (
      <ul className="space-y-2">
        {groups.map((g) => (
          <li key={g.id} className="rounded-lg border border-border p-3 text-meta">
            <p className="font-medium">{g.id}. {g.prompt}</p>
            <p className="mt-1 text-fg-muted">
              Choices: {g.choices.join(", ")} · <span className="font-semibold text-success-fg">Correct: {valueOfRow(q.correct_answers, g.id) ?? "none"}</span>
            </p>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="space-y-1.5">
      {q.options.map((o, i) => {
        const correct = q.correct_answers.includes(letter(i));
        return (
          <li
            key={i}
            className={`rounded-lg border p-3 text-meta ${correct ? "border-success/40 bg-success-subtle text-success-fg" : "border-border"}`}
          >
            <Markdown zoom={false} className="prose-sm">{o}</Markdown>
            {correct && <span className="sr-only">Correct answer</span>}
          </li>
        );
      })}
    </ul>
  );
}

async function Detail({ params, searchParams }: { params: Promise<{ questionId: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  await connection();
  await requireAdmin();
  const { questionId } = await params;
  const { error, saved } = await searchParams;
  if (!isUuid(questionId)) notFound();

  const supabase = await createClient();
  const { data, error: loadError } = await supabase.rpc("admin_get_reported_question", { p_question_id: questionId });
  if (loadError || !data) notFound();
  const { question: q, reports } = data as { question: Question; reports: Report[] };
  const open = reports.filter((r) => r.status === "open");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${q.exam_code} · question #${q.number}`}
        description={q.exam_title}
        actions={<Link href={`/admin/questions/${q.id}`} className={buttonClass({ variant: "secondary" })}>Edit question</Link>}
      />

      {saved && (
        <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">
          Question saved.{open.length > 0 ? " Close the reports below when you are done." : ""}
        </p>
      )}

      {error && <FlashMessage message="Could not update the reports. Please try again." />}

      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-card font-semibold">Question</h2>
          {!q.is_active && <Badge tone="warning">Hidden: no longer in the question file</Badge>}
          {q.needs_review && <Badge tone="warning">Hidden: needs review</Badge>}
        </div>
        <Markdown className="prose-base">{q.question_text}</Markdown>
        <Solution q={q} />
        {q.explanation && (
          <div className="space-y-1 border-t border-border-subtle pt-4">
            <h3 className="text-meta font-semibold">Explanation</h3>
            <Markdown className="prose-sm text-fg-muted">{q.explanation}</Markdown>
          </div>
        )}
        <p className="border-t border-border-subtle pt-4 text-label text-fg-muted">
          Source id <code className="rounded bg-surface-2 px-1 py-0.5 font-medium text-fg">{q.source_id}</code> in the {q.exam_code} question file.
          Use <strong className="font-medium text-fg">Edit question</strong> to fix it here: a question saved in the app is not overwritten by the next import.
        </p>
      </Card>

      <section className="space-y-3" aria-labelledby="reports-title">
        <h2 id="reports-title" className="text-section font-semibold tracking-tight">
          Reports ({reports.length})
        </h2>
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-border-subtle">
            {reports.map((r) => (
              <li key={r.id} className="space-y-1.5 px-4 py-3 text-meta sm:px-5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{reportLabel(r.category)}</span>
                  <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                  {r.content_changed && <Badge tone="info">Question edited since</Badge>}
                </p>
                {r.message && <p className="whitespace-pre-wrap break-words">{r.message}</p>}
                <p className="text-label text-fg-muted">
                  {r.reporter_email ?? "A deleted account"} · <LocalDateTime iso={r.created_at} />
                  {r.mode && <> · {r.mode === "timed" ? "exam" : "practice"}</>}
                  {r.selected.length > 0 && <> · chose {parseGroups(q.options) ? describeAnswers(r.selected) : r.selected.join(", ")}</>}
                </p>
                {r.admin_note && <p className="text-label text-fg-muted">Note: {r.admin_note}</p>}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {open.length > 0 && (
        <Card className="max-w-xl space-y-4 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-card font-semibold">Close the {open.length === 1 ? "report" : `${open.length} open reports`}</h2>
            <p className="text-meta text-fg-muted">Resolved means the question is fixed or was fine. Dismiss it if the report was not valid. Each reporter sees the result in My reports.</p>
          </div>
          <form action={closeReports} className="space-y-3">
            <input type="hidden" name="questionId" value={q.id} />
            <label className="block space-y-1.5">
              <span className="block text-meta font-medium">Note to the reporters (optional)</span>
              <Textarea name="note" rows={2} maxLength={REPORT_MESSAGE_MAX} className="text-meta" placeholder="What was changed, or why it was dismissed" />
              <span className="block text-label text-fg-muted">Everyone with an open report on this question sees it in My reports. Do not write the answer in it.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <SubmitButton name="status" value="resolved">Mark as resolved</SubmitButton>
              <SubmitButton name="status" value="dismissed" variant="secondary">Dismiss</SubmitButton>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

export default function ReportedQuestionPage(props: { params: Promise<{ questionId: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Question" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <Detail {...props} />
    </Suspense>
  );
}
