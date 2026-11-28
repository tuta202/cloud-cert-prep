import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { TimedSetup } from "@/components/exam-runner/timed-setup";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { IconArrowRight } from "@/components/ui/icons";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { startPractice } from "./actions";

type Overview = {
  available: number;
  answered: number;
  correct: number;
  bookmarked: number;
  noted: number;
  practice: { id: string; current_index: number; total: number; source: string } | null;
  timed: { id: string } | null;
  history: { id: string; submitted_at: string | null; correct_count: number | null; score_percent: number | null; total: number }[];
};

async function ExamDetail({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  await connection(); // per-user, request-time data follows
  const { code } = await params;
  const { error } = await searchParams;
  const exam = (await getExams()).find((e) => e.code === decodeURIComponent(code));
  if (!exam) notFound();

  // One call for the counts, pools, open sessions and recent timed exams.
  const supabase = await createClient();
  const { data: ov, error: ovError } = await supabase.rpc("get_exam_overview", { p_exam_id: exam.id });
  if (ovError || !ov) throw new Error(`Could not load this exam: ${ovError?.message ?? "no data"}`);
  const overview = ov as Overview;
  const { available, answered, correct, bookmarked, noted, practice: open, timed: openTimed, history } = overview;

  const progress = { answered, correct, wrong: answered - correct };
  const unanswered = Math.max(0, available - answered);
  const accuracy = answered ? Math.round((correct / answered) * 100) : null;
  const poolOptions = [
    { value: "all", label: "All questions", n: available },
    { value: "unanswered", label: "Not answered yet", n: unanswered },
    { value: "wrong", label: "Answered wrong last time", n: progress.wrong },
    { value: "bookmarked", label: "Bookmarked", n: bookmarked },
    { value: "noted", label: "With my notes", n: noted },
  ];
  const openSource = open?.source ?? "all";

  const stats = [
    { label: "Attempted", value: `${progress.answered}/${available}`, tone: "" },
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
          <StatTile key={s.label} label={s.label} value={s.value} tone={s.tone} />
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col p-5 sm:p-6">
          <CardTitle className="text-section">Practice</CardTitle>
          <p className="mt-1 text-meta text-fg-muted">No timer. Check each answer, read the explanation and keep personal notes.</p>
          {open && (
            <Link href={`/attempts/${open.id}`} className={buttonClass({ className: "mt-5 w-full" })}>
              Continue · question {open.current_index + 1} of {open.total}{openSource !== "all" ? ` (${openSource})` : ""}
            </Link>
          )}
          <form action={startPractice} className="mt-5 space-y-3">
            <input type="hidden" name="examId" value={exam.id} />
            <input type="hidden" name="code" value={exam.code} />
            <Field group label={open ? "Or start a new session with" : "Practice with"}>
              <Select
                name="source"
                defaultValue="all"
                aria-label="Question pool"
                options={poolOptions.map((o) => ({ value: o.value, label: o.label, meta: String(o.n), disabled: o.n === 0 }))}
              />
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

      {history.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Recent timed exams</SectionTitle>
          <Card className="divide-y divide-border">
            {history.map((h) => {
              const score = Number(h.score_percent);
              return (
                <Link key={h.id} href={`/attempts/${h.id}/result`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-2 first:rounded-t-xl last:rounded-b-xl">
                  <span className="text-meta">
                    {h.submitted_at ? new Date(h.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                    <span className="text-fg-muted"> · {h.correct_count}/{h.total} correct</span>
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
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
