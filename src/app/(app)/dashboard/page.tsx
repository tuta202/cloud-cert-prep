import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProgress } from "@/lib/stats";
import type { Exam, Provider } from "@/types/db";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { IconArrowRight, IconClock } from "@/components/ui/icons";

const PROVIDER_LABEL: Record<Provider, string> = { aws: "AWS", gcp: "Google Cloud", azure: "Microsoft Azure" };

async function Welcome() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const meta = (data?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const first = (meta.full_name ?? meta.name ?? data?.claims?.email ?? "").split(/[\s@]/)[0];
  return (
    <PageHeader
      title={first ? `Welcome back, ${first}` : "Welcome back"}
      description="Pick up where you left off, or start a new practice session."
    />
  );
}

async function Continue() {
  await connection();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from("attempts")
    .select("id, mode, current_index, question_ids, deadline_at, config, exams(code, title)")
    .eq("status", "in_progress")
    .or(`deadline_at.is.null,deadline_at.gt.${nowIso}`)
    .order("started_at", { ascending: false }).limit(4);
  if (!data || data.length === 0) return null;
  const now = new Date().getTime();

  return (
    <section className="space-y-3">
      <SectionTitle>Continue learning</SectionTitle>
      <ul className="grid gap-3 md:grid-cols-2">
        {data.map((a) => {
          const exam = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { code: string; title: string };
          const total = (a.question_ids as string[]).length;
          const pct = total ? Math.round(((a.current_index + 1) / total) * 100) : 0;
          const left = a.deadline_at ? Math.max(0, Math.round((Date.parse(a.deadline_at) - now) / 60000)) : null;
          const source = (a.config as { source?: string } | null)?.source;
          return (
            <li key={a.id}>
              <Link href={`/attempts/${a.id}`} className="group block rounded-xl border border-border bg-surface p-4 transition-colors duration-150 hover:border-brand/50">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-card font-semibold">{exam.title}</p>
                    <p className="mt-0.5 text-meta text-fg-muted">
                      {a.mode === "practice" ? `Practice${source && source !== "all" ? ` · ${source}` : ""}` : "Timed exam"} · question {a.current_index + 1} of {total}
                    </p>
                  </div>
                  {left !== null ? (
                    <Badge tone="warning"><IconClock className="size-3.5" />{left} min left</Badge>
                  ) : (
                    <IconArrowRight className="mt-1 size-4 text-fg-subtle transition-colors group-hover:text-brand-fg" />
                  )}
                </div>
                <Progress value={pct} label="Session progress" className="mt-4" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function ExamsAndStats() {
  await connection();
  const supabase = await createClient();
  const { data: exams, error } = await supabase
    .from("exams")
    .select("id, code, provider, title, question_count, default_duration_min, default_question_total, pass_percent")
    .order("provider").order("title");
  if (error) {
    return <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load exams: {error.message}</p>;
  }

  const list = (exams ?? []) as Exam[];
  const rows = await Promise.all(list.map(async (e) => ({ exam: e, ...(await getProgress(supabase, e.id)) })));
  const [notes, mocks] = await Promise.all([
    supabase.from("question_notes").select("question_id", { count: "exact", head: true }),
    supabase.from("attempts").select("id", { count: "exact", head: true }).eq("mode", "timed").neq("status", "in_progress"),
  ]);

  const attempted = rows.reduce((s, r) => s + r.answered, 0);
  const correct = rows.reduce((s, r) => s + r.correct, 0);
  const stats = [
    { label: "Questions attempted", value: String(attempted) },
    { label: "Accuracy", value: attempted ? `${Math.round((correct / attempted) * 100)}%` : "–" },
    { label: "Mock exams taken", value: String(mocks.count ?? 0) },
    { label: "Notes saved", value: String(notes.count ?? 0) },
  ];

  if (rows.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-card font-semibold">No exams available yet</p>
        <p className="mt-1 text-meta text-fg-muted">Import a question bank to get started (see the README).</p>
      </Card>
    );
  }

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-meta text-fg-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{s.value}</dd>
          </Card>
        ))}
      </dl>

      <section className="space-y-3">
        <SectionTitle>Your exams</SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ exam, answered, correct: right }) => {
            const pct = exam.question_count ? Math.round((answered / exam.question_count) * 100) : 0;
            const acc = answered ? Math.round((right / answered) * 100) : null;
            return (
              <li key={exam.id}>
                <Link href={`/exams/${exam.code}`} className="group flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-colors duration-150 hover:border-brand/50">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="brand">{PROVIDER_LABEL[exam.provider]}</Badge>
                    <span className="text-label text-fg-muted">{exam.code}</span>
                  </div>
                  <h3 className="mt-3 text-card font-semibold leading-snug">{exam.title}</h3>
                  <p className="mt-1 text-meta text-fg-muted">{exam.question_count} questions · {exam.default_question_total}-question mock, {exam.default_duration_min} min</p>

                  <div className="mt-5 space-y-2">
                    <div className="flex items-baseline justify-between text-meta">
                      <span className="text-fg-muted">Progress</span>
                      <span className="font-medium tabular-nums">{pct}%</span>
                    </div>
                    <Progress value={pct} label={`${exam.title} progress`} />
                    <p className="text-label text-fg-muted">
                      {answered} attempted{acc !== null ? ` · ${acc}% accuracy` : ""}
                    </p>
                  </div>

                  <span className="mt-5 inline-flex items-center gap-1.5 text-meta font-medium text-brand-fg">
                    {answered > 0 ? "Continue learning" : "Start learning"}
                    <IconArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

async function RecentResults() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("attempts")
    .select("id, submitted_at, score_percent, correct_count, question_ids, status, exams(code, pass_percent)")
    .eq("mode", "timed").neq("status", "in_progress")
    .order("submitted_at", { ascending: false }).limit(5);
  if (!data || data.length === 0) return null;

  return (
    <section className="space-y-3">
      <SectionTitle>Recent mock exams</SectionTitle>
      <Card className="divide-y divide-border">
        {data.map((a) => {
          const exam = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { code: string; pass_percent: number };
          const score = Number(a.score_percent ?? 0);
          const passed = score >= exam.pass_percent;
          return (
            <Link key={a.id} href={`/attempts/${a.id}/result`} className="flex items-center justify-between gap-4 px-4 py-3 transition-colors duration-150 hover:bg-surface-2 first:rounded-t-xl last:rounded-b-xl">
              <div className="min-w-0">
                <p className="text-meta font-medium">{exam.code}</p>
                <p className="text-label text-fg-muted">
                  {a.submitted_at ? new Date(a.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                  {" · "}{a.correct_count}/{(a.question_ids as string[]).length} correct
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={passed ? "success" : "danger"}>{passed ? "Passed" : "Not passed"}</Badge>
                <span className="w-12 text-right text-card font-semibold tabular-nums">{score}%</span>
              </div>
            </Link>
          );
        })}
      </Card>
    </section>
  );
}

function ExamsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] rounded-xl" />)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1].map((i) => <Skeleton key={i} className="h-52 rounded-xl" />)}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <Suspense fallback={<PageHeader title="Welcome back" />}><Welcome /></Suspense>
      <Suspense><Continue /></Suspense>
      <Suspense fallback={<ExamsSkeleton />}><ExamsAndStats /></Suspense>
      <Suspense><RecentResults /></Suspense>
    </div>
  );
}
