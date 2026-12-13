import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { getMyAccess } from "@/lib/access";
import { TimedSetup } from "@/components/exam-runner/timed-setup";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashMessage } from "@/components/ui/flash-message";
import { AbandonButton } from "@/components/exam-runner/abandon-button";
import { PracticePool } from "@/components/exam-runner/practice-pool";
import { IconArrowRight } from "@/components/ui/icons";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { startPractice } from "./actions";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: decodeURIComponent(code) };
}

type Overview = {
  available: number;
  max_number: number;
  answered: number;
  wrong: number;
  bookmarked: number;
  noted: number;
  practice: { id: string; current_index: number; total: number; source: string; from: number | null; to: number | null } | null;
  timed: { id: string; total: number } | null;
  history: {
    id: string;
    mode: "practice" | "timed";
    status: "submitted" | "expired";
    submitted_at: string | null;
    correct_count: number | null;
    score_percent: number | null;
    total: number;
    answered: number;
  }[];
};

const POOL_NAMES: Record<string, string> = { unanswered: "not answered yet", wrong: "wrong last time", bookmarked: "bookmarked", noted: "with notes" };

/** Banner texts for the `?error=` codes the actions redirect with. Only these exact codes are accepted. */
const ERRORS: Record<string, string> = {
  empty: "No questions match that selection. Try another pool or a different range.",
  running: "You already have a timed exam in progress for this exam. Resume it, or abandon it first.",
  signin: "Your session has ended. Please sign in again.",
  generic: "Something went wrong. Please try again.",
};

async function ExamDetail({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  await connection(); // per-user, request-time data follows
  const { code } = await params;
  const { error } = await searchParams;
  const exam = (await getExams()).find((e) => e.code === decodeURIComponent(code));
  if (!exam) notFound();
  if (!(await getMyAccess()).examIds.has(exam.id)) {
    return (
      <div className="space-y-6">
        <PageHeader title={exam.title} description={exam.code} />
        <Card className="p-8 text-center">
          <p className="text-card font-semibold">You do not have access to this exam</p>
          <p className="mt-1 text-meta text-fg-muted">Ask the administrator to give you access.</p>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: ov, error: ovError } = await supabase.rpc("get_exam_overview", { p_exam_id: exam.id });
  if (ovError || !ov) throw new Error(`Could not load this exam: ${ovError?.message ?? "no data"}`);
  const overview = ov as Overview;
  const { available, answered, wrong, bookmarked, noted, practice: open, timed: openTimed, history } = overview;

  const unanswered = Math.max(0, available - answered);
  const poolOptions = [
    { value: "all", label: "All questions", n: available },
    { value: "unanswered", label: "Not answered yet", n: unanswered },
    { value: "wrong", label: "Wrong last time", n: wrong },
    { value: "bookmarked", label: "Bookmarked", n: bookmarked },
    { value: "noted", label: "With my notes", n: noted },
  ];
  // What the open session covers, e.g. "bookmarked" or "questions 100–150" (nothing when it is simply everything).
  const openScope = [
    open && open.source !== "all" ? (POOL_NAMES[open.source] ?? open.source) : null,
    open && open.from != null && open.to != null ? `questions ${open.from}–${open.to}` : null,
  ].filter(Boolean).join(", ");

  const stats = [
    { label: "Answered", value: `${answered}/${available}`, tone: "" },
    { label: "Bookmarked", value: String(bookmarked), tone: "" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={exam.title}
        description={`${exam.code} · ${available} questions · timed exams pass at ${exam.pass_percent}%`}
      />
      {error && <FlashMessage message={ERRORS[error] ?? ERRORS.generic} />}

      <dl className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <StatTile key={s.label} label={s.label} value={s.value} tone={s.tone} />
        ))}
      </dl>

      {wrong > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
          <div>
            <p className="text-card font-semibold">{wrong} {wrong === 1 ? "question" : "questions"} you got wrong</p>
            <p className="text-meta text-fg-muted">Answer one right and it leaves this list.</p>
          </div>
          <form action={startPractice}>
            <input type="hidden" name="examId" value={exam.id} />
            <input type="hidden" name="code" value={exam.code} />
            <input type="hidden" name="source" value="wrong" />
            {open ? (
              <ConfirmSubmit
                title="Replace your session in progress?"
                description={`You are on question ${open.current_index + 1} of ${open.total}. Starting a new session ends it and saves its summary under Past sessions. Your answers, notes and bookmarks are kept.`}
                confirmLabel="Start new session"
              >
                Practice them now
              </ConfirmSubmit>
            ) : (
              <SubmitButton pendingLabel="Starting…">Practice them now</SubmitButton>
            )}
          </form>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col p-5 sm:p-6">
          <CardTitle className="text-section">Practice</CardTitle>
          <p className="mt-1 text-meta text-fg-muted">No timer. Check each answer, read the explanation and keep personal notes. You get a summary at the end.</p>
          {open && (
            <Link href={`/attempts/${open.id}`} className={buttonClass({ size: "lg", className: "mt-5 w-full" })}>
              Continue · question {open.current_index + 1} of {open.total}{openScope ? ` (${openScope})` : ""}
            </Link>
          )}
          <form action={startPractice} className="mt-5 space-y-3">
            <input type="hidden" name="examId" value={exam.id} />
            <input type="hidden" name="code" value={exam.code} />
            <PracticePool label={open ? "Or start a new session with" : "Practice with"} options={poolOptions} max={overview.max_number || available} />
            {open ? (
              <ConfirmSubmit
                variant="secondary"
                className="w-full"
                title="Replace your session in progress?"
                description={`You are on question ${open.current_index + 1} of ${open.total}. Starting a new session ends it and saves its summary under Past sessions. Your answers, notes and bookmarks are kept.`}
                confirmLabel="Start new session"
              >
                Start new session
              </ConfirmSubmit>
            ) : (
              <SubmitButton size="lg" className="w-full" pendingLabel="Starting…">
                Start practice
              </SubmitButton>
            )}
          </form>
        </Card>

        <Card className="p-5 sm:p-6">
          <CardTitle className="text-section">Timed mock exam</CardTitle>
          <p className="mt-1 text-meta text-fg-muted">Pick a preset or set your own length and time. Answers are revealed after you submit.</p>
          {openTimed ? (
            <div className="mt-5 space-y-3 rounded-lg border border-warning/40 bg-warning-subtle p-4">
              <p className="text-meta font-medium text-warning-fg">
                You have an exam in progress ({openTimed.total} question{openTimed.total === 1 ? "" : "s"}). Its clock is still running.
              </p>
              <div className="flex items-center justify-between gap-3">
                <Link href={`/attempts/${openTimed.id}`} className={buttonClass({ size: "lg" })}>
                  Resume exam
                  <IconArrowRight className="size-4" />
                </Link>
                <AbandonButton attemptId={openTimed.id} code={exam.code} />
              </div>
              <p className="text-label text-fg-muted">Finish or abandon it to start another timed exam.</p>
            </div>
          ) : (
            <TimedSetup
              examId={exam.id}
              code={exam.code}
              defaultTotal={exam.default_question_total}
              defaultMinutes={exam.default_duration_min}
              pools={{ all: available, unanswered, wrong, bookmarked, noted }}
            />
          )}
        </Card>
      </div>

      {history.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Past sessions</SectionTitle>
          <Card className="divide-y divide-border">
            {history.map((h) => {
              const timed = h.mode !== "practice";
              const score = Number(h.score_percent ?? 0);
              const passed = score >= exam.pass_percent;
              return (
                <Link key={h.id} href={`/attempts/${h.id}/result`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-2 first:rounded-t-xl last:rounded-b-xl">
                  <span className="min-w-0 text-meta">
                    <span className="font-medium">{timed ? "Timed exam" : "Practice"}</span>
                    <span className="text-fg-muted">
                      {" · "}
                      {h.submitted_at ? new Date(h.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                      {" · "}
                      {timed ? `${h.correct_count ?? 0}/${h.total} correct${h.status === "expired" ? " · time ran out" : ""}` : `${h.answered} of ${h.total} answered · ${h.correct_count ?? 0} correct`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    {timed && <Badge tone={passed ? "success" : "danger"}>{passed ? "Passed" : "Not passed"}</Badge>}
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
