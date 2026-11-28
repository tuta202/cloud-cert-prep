import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getPoolCounts, getProgress } from "@/lib/stats";
import type { Exam } from "@/types/db";
import { TimedSetup } from "@/components/exam-runner/timed-setup";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { IconArrowRight } from "@/components/ui/icons";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { startPractice } from "./actions";

async function ExamDetail({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  await connection(); // request-time value (current time) follows
  const { code } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("exams")
    .select("id, code, provider, title, question_count, default_duration_min, default_question_total, pass_percent")
    .eq("code", decodeURIComponent(code)).maybeSingle();
  if (!data) notFound();
  const exam = data as Exam;

  const { data: open } = await supabase
    .from("attempts").select("id, current_index, question_ids, config")
    .eq("exam_id", exam.id).eq("mode", "practice").eq("status", "in_progress")
    .order("started_at", { ascending: false }).limit(1).maybeSingle();

  const [progress, pools] = await Promise.all([getProgress(supabase, exam.id), getPoolCounts(supabase, exam.id)]);
  const unanswered = Math.max(0, pools.available - progress.answered);
  const accuracy = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : null;
  const poolOptions = [
    { value: "all", label: "All questions", n: pools.available },
    { value: "unanswered", label: "Not answered yet", n: unanswered },
    { value: "wrong", label: "Answered wrong last time", n: progress.wrong },
    { value: "bookmarked", label: "Bookmarked", n: pools.bookmarked },
    { value: "noted", label: "With my notes", n: pools.noted },
  ];
  const openSource = (open?.config as { source?: string } | null)?.source ?? "all";
  const nowIso = new Date().toISOString();
  const { data: openTimed } = await supabase
    .from("attempts").select("id, deadline_at, question_ids")
    .eq("exam_id", exam.id).eq("mode", "timed").eq("status", "in_progress").gt("deadline_at", nowIso)
    .order("started_at", { ascending: false }).limit(1).maybeSingle();
  const { data: history } = await supabase
    .from("attempts").select("id, mode, status, submitted_at, correct_count, score_percent, question_ids")
    .eq("exam_id", exam.id).eq("mode", "timed").neq("status", "in_progress")
    .order("submitted_at", { ascending: false }).limit(5);

  const stats = [
    { label: "Attempted", value: `${progress.answered}/${pools.available}`, tone: "" },
    { label: "Accuracy", value: accuracy === null ? "–" : `${accuracy}%`, tone: "" },
    { label: "Wrong last time", value: String(progress.wrong), tone: progress.wrong ? "text-danger-fg" : "" },
    { label: "Not answered", value: String(unanswered), tone: "" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={exam.title}
        description={`${exam.code} · ${exam.question_count} questions · pass mark ${exam.pass_percent}%`}
        actions={<Badge tone="brand">{exam.provider.toUpperCase()}</Badge>}
      />
      {error && <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">{error}</p>}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-meta text-fg-muted">{s.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${s.tone}`}>{s.value}</dd>
          </Card>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col p-5 sm:p-6">
          <CardTitle className="text-section">Practice</CardTitle>
          <p className="mt-1 text-meta text-fg-muted">No timer. Check each answer, read the explanation and keep personal notes.</p>
          {open && (
            <Link href={`/attempts/${open.id}`} className={buttonClass({ className: "mt-5 w-full" })}>
              Continue · question {open.current_index + 1} of {(open.question_ids as string[]).length}{openSource !== "all" ? ` (${openSource})` : ""}
            </Link>
          )}
          <form action={startPractice} className="mt-5 space-y-3">
            <input type="hidden" name="examId" value={exam.id} />
            <input type="hidden" name="code" value={exam.code} />
            <Field label={open ? "Or start a new session with" : "Practice with"}>
              <Select name="source" defaultValue="all">
                {poolOptions.map((o) => (
                  <option key={o.value} value={o.value} disabled={o.n === 0}>{o.label} ({o.n})</option>
                ))}
              </Select>
            </Field>
            <button className={buttonClass({ variant: open ? "secondary" : "primary", className: "w-full" })}>
              {open ? "Start new session" : "Start practice"}
            </button>
            {open && <p className="text-label text-fg-muted">A new session replaces the one in progress. Your per-question history is kept.</p>}
          </form>
        </Card>

        <Card className="p-5 sm:p-6">
          <CardTitle className="text-section">Timed mock exam</CardTitle>
          <p className="mt-1 text-meta text-fg-muted">Pick a preset or set your own length and time. Answers are revealed after you submit.</p>
          {openTimed && (
            <Link href={`/attempts/${openTimed.id}`} className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-subtle px-4 py-3 text-meta font-medium text-warning-fg transition-colors hover:border-warning">
              Resume exam in progress
              <IconArrowRight className="size-4" />
            </Link>
          )}
          <TimedSetup examId={exam.id} code={exam.code} defaultTotal={exam.default_question_total} defaultMinutes={exam.default_duration_min} available={exam.question_count} />
        </Card>
      </div>

      {history && history.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Recent timed exams</SectionTitle>
          <Card className="divide-y divide-border">
            {history.map((h) => {
              const score = Number(h.score_percent);
              return (
                <Link key={h.id} href={`/attempts/${h.id}/result`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-2 first:rounded-t-xl last:rounded-b-xl">
                  <span className="text-meta">
                    {h.submitted_at ? new Date(h.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                    <span className="text-fg-muted"> · {h.correct_count}/{(h.question_ids as string[]).length} correct</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Badge tone={score >= exam.pass_percent ? "success" : "danger"}>{score >= exam.pass_percent ? "Passed" : "Not passed"}</Badge>
                    <span className="w-12 text-right text-card font-semibold tabular-nums">{score}%</span>
                  </span>
                </Link>
              );
            })}
          </Card>
        </section>
      )}
    </div>
  );
}

function ExamSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-2"><Skeleton className="h-8 w-72" /><Skeleton className="h-5 w-96 max-w-full" /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] rounded-xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></div>
    </div>
  );
}

export default function ExamPage(props: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<ExamSkeleton />}>
      <ExamDetail {...props} />
    </Suspense>
  );
}
