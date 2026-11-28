import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDashboard } from "@/lib/dashboard";
import { getExams } from "@/lib/exams";
import { TINT_BG, tintFor } from "@/lib/tint";
import type { Provider } from "@/types/db";
import { ActivityChart } from "@/components/ui/activity-chart";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconArrowUpRight, IconClock, IconCloud, IconPlay, IconTarget } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/cn";

const PROVIDER_LABEL: Record<Provider, string> = { aws: "AWS", gcp: "Google Cloud", azure: "Microsoft Azure" };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Hero() {
  await connection();
  const supabase = await createClient();
  const [{ data: auth }, dash, exams] = await Promise.all([supabase.auth.getClaims(), getDashboard(), getExams()]);
  const open = dash.open[0];
  const firstExam = exams[0];
  const meta = (auth?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const first = (meta.full_name ?? meta.name ?? auth?.claims?.email ?? "").split(/[\s@]/)[0];
  const href = open ? `/attempts/${open.id}` : firstExam ? `/exams/${firstExam.code}` : null;

  return (
    <PageHeader
      title="Progress"
      description={first ? `Welcome back, ${first}. Here is how your preparation is going.` : "Here is how your preparation is going."}
      actions={
        href && (
          <Link href={href} className={buttonClass({ size: "md" })}>
            {open ? "Continue learning" : "Start learning"}
            <IconArrowUpRight className="size-4" />
          </Link>
        )
      }
    />
  );
}

async function ExamCards() {
  await connection();
  let list;
  let dash;
  try {
    [list, dash] = await Promise.all([getExams(), getDashboard()]);
  } catch (e) {
    return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">{e instanceof Error ? e.message : "Could not load exams"}</p>;
  }
  if (list.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-card font-semibold">No exams available yet</p>
        <p className="mt-1 text-meta text-fg-muted">Import a question bank to get started (see the README).</p>
      </Card>
    );
  }
  const byExam = new Map(dash.progress.map((p) => [p.exam_id, p]));
  const rows = list.map((e, i) => ({ exam: e, tint: tintFor(e.provider, i), answered: byExam.get(e.id)?.answered ?? 0, correct: byExam.get(e.id)?.correct ?? 0 }));

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ exam, tint, answered, correct }) => {
        const pct = exam.question_count ? Math.round((answered / exam.question_count) * 100) : 0;
        const acc = answered ? Math.round((correct / answered) * 100) : null;
        return (
          <li key={exam.id}>
            <Link
              href={`/exams/${exam.code}`}
              className={cn("group flex h-full min-h-52 flex-col rounded-2xl p-5 transition-shadow duration-150 hover:shadow-lg", TINT_BG[tint])}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-surface/70 text-fg" aria-hidden>
                  <IconCloud />
                </span>
                <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface/70 text-fg opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
                  <IconArrowUpRight className="size-4" />
                </span>
              </div>

              <div className="mt-auto pt-8">
                <h3 className="text-card font-semibold leading-snug text-fg">{exam.title}</h3>
                <p className="mt-0.5 text-label text-fg/80">
                  {PROVIDER_LABEL[exam.provider]} · {exam.code}
                </p>

                <div className="mt-4 flex items-baseline justify-between text-label text-fg/80">
                  <span>Questions attempted</span>
                  <span className="font-medium tabular-nums text-fg">
                    {answered}/{exam.question_count}
                  </span>
                </div>
                <div
                  role="progressbar" aria-label={`${exam.title} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fg/10"
                >
                  <div className="h-full rounded-full bg-fg transition-[width] duration-200" style={{ width: `${pct}%` }} />
                </div>
                {acc !== null && <p className="mt-2 text-label text-fg/80">{acc}% accuracy</p>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function Statistics() {
  await connection();
  const dash = await getDashboard();
  const attempted = dash.progress.reduce((n, r) => n + r.answered, 0);
  const correct = dash.progress.reduce((n, r) => n + r.correct, 0);

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
      <StatTile label="Questions attempted" value={String(attempted)} />
      <StatTile label="Accuracy" value={attempted ? `${Math.round((correct / attempted) * 100)}%` : "–"} />
      <StatTile label="Mock exams taken" value={String(dash.mocks)} />
      <StatTile label="Notes saved" value={String(dash.notes)} />
    </dl>
  );
}

async function Activity() {
  await connection();
  const { activity } = await getDashboard();
  const total = activity.reduce((n, d) => n + d.n, 0);
  const points = activity.map((d) => ({
    label: new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: d.n,
  }));

  return (
    <Card className="p-5">
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{total}</p>
      <p className="mb-4 text-label text-fg-muted">Questions practiced in the last {activity.length} days</p>
      <ActivityChart points={points} summary={`${total} questions practiced in the last ${activity.length} days`} />
    </Card>
  );
}

type Row = {
  id: string;
  href: string;
  action: string;
  title: string;
  sub: string;
  date: string;
  result: React.ReactNode;
  kind: "practice" | "timed";
};

async function Sessions() {
  await connection();
  const { open, done } = await getDashboard();

  const rows: Row[] = [
    ...open.map((a): Row => ({
      id: a.id, href: `/attempts/${a.id}`, action: "Resume", kind: a.mode === "practice" ? "practice" : "timed",
      title: a.exam_title,
      sub: `${a.mode === "practice" ? "Practice" : "Timed exam"} · question ${a.current_index + 1} of ${a.total}`,
      date: a.started_at,
      result: <span className="text-meta text-fg-muted tabular-nums">{Math.round(((a.current_index + 1) / Math.max(1, a.total)) * 100)}% done</span>,
    })),
    ...done.map((a): Row => {
      const score = Number(a.score_percent ?? 0);
      return {
        id: a.id, href: `/attempts/${a.id}/result`, action: "Results", kind: "timed",
        title: a.exam_title,
        sub: `Mock exam · ${a.correct_count}/${a.total} correct`,
        date: a.submitted_at ?? "",
        result: (
          <span className={cn("text-meta font-semibold tabular-nums", score >= a.pass_percent ? "text-success-fg" : "text-danger-fg")}>{score}%</span>
        ),
      };
    }),
  ].sort((x, y) => (x.date < y.date ? 1 : -1));

  return (
    <Card className="p-5">
      <h2 className="text-section font-semibold tracking-tight">Recent sessions</h2>
      {rows.length === 0 ? (
        <div className="mt-4 rounded-xl bg-surface-2 p-8 text-center">
          <p className="text-card font-semibold">No sessions yet</p>
          <p className="mt-1 text-meta text-fg-muted">Start practicing or take a mock exam and it will show up here.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 hidden grid-cols-[minmax(0,2fr)_7rem_5rem_6.5rem] gap-3 px-4 text-label font-medium text-fg-muted sm:grid">
            <span>Session</span><span>Date</span><span>Progress</span><span className="sr-only">Action</span>
          </div>
          <ul className="mt-2 space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[minmax(0,2fr)_7rem_5rem_6.5rem] sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl text-fg", r.kind === "practice" ? "bg-tint-blue" : "bg-tint-yellow")} aria-hidden>
                    {r.kind === "practice" ? <IconPlay className="size-4" /> : <IconClock className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-meta font-semibold">{r.title}</p>
                    <p className="truncate text-label text-fg-muted">{r.sub}</p>
                  </div>
                </div>
                <span className="hidden text-meta text-fg-muted sm:block">{r.date ? fmtDate(r.date) : ""}</span>
                <span className="hidden sm:block">{r.result}</span>
                <Link href={r.href} className={buttonClass({ size: "sm", className: "justify-self-end sm:w-full" })}>
                  {r.action}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function CardsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading exams">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <Suspense fallback={<PageHeader title="Progress" />}><Hero /></Suspense>

      <Suspense fallback={<CardsSkeleton />}><ExamCards /></Suspense>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-section font-semibold tracking-tight">
            <IconTarget className="size-5 text-fg-muted" />Statistics
          </h2>
          <Suspense fallback={<Skeleton className="h-24 rounded-2xl" />}><Statistics /></Suspense>
          <Suspense fallback={<Skeleton className="h-60 rounded-2xl" />}><Activity /></Suspense>
        </section>

        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}><Sessions /></Suspense>
      </div>
    </div>
  );
}
