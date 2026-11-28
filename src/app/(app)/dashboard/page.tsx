import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProgress } from "@/lib/stats";
import type { Exam, Provider } from "@/types/db";

const PROVIDER_LABEL: Record<Provider, string> = { aws: "AWS", gcp: "Google Cloud", azure: "Microsoft Azure" };

async function Continue() {
  await connection(); // request-time value (current time) follows
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from("attempts")
    .select("id, mode, current_index, question_ids, deadline_at, config, exams(code, title)")
    .eq("status", "in_progress")
    .or(`deadline_at.is.null,deadline_at.gt.${nowIso}`)
    .order("started_at", { ascending: false }).limit(5);
  if (!data || data.length === 0) return null;
  const now = new Date().getTime();

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Continue where you left off</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.map((a) => {
          const exam = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { code: string; title: string };
          const total = (a.question_ids as string[]).length;
          const left = a.deadline_at ? Math.max(0, Math.round((Date.parse(a.deadline_at) - now) / 60000)) : null;
          const source = (a.config as { source?: string } | null)?.source;
          return (
            <li key={a.id}>
              <Link href={`/attempts/${a.id}`} className="flex items-center justify-between gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950 dark:hover:bg-amber-900">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{exam.title}</span>
                  <span className="text-sm text-slate-600 dark:text-slate-300">
                    {a.mode === "practice" ? `Practice${source && source !== "all" ? ` · ${source}` : ""}` : "Timed exam"} · question {a.current_index + 1}/{total}
                    {left !== null && ` · ${left} min left`}
                  </span>
                </span>
                <span aria-hidden>→</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Exams() {
  await connection();
  const supabase = await createClient();
  const { data: exams, error } = await supabase
    .from("exams")
    .select("id, code, provider, title, question_count, default_duration_min, default_question_total, pass_percent")
    .order("provider").order("title");
  if (error) return <p role="alert" className="text-red-600">Could not load exams: {error.message}</p>;

  const list = (exams ?? []) as Exam[];
  const withProgress = await Promise.all(list.map(async (e) => ({ exam: e, ...(await getProgress(supabase, e.id)) })));
  if (withProgress.length === 0) {
    return <p className="text-slate-600 dark:text-slate-400">No exams yet. Import a question bank first (see README).</p>;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {withProgress.map(({ exam, answered, correct }) => {
        const pct = exam.question_count ? Math.round((answered / exam.question_count) * 100) : 0;
        const acc = answered ? Math.round((correct / answered) * 100) : null;
        return (
          <Link key={exam.id} href={`/exams/${exam.code}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400 hover:shadow dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">{PROVIDER_LABEL[exam.provider]}</p>
            <h2 className="mt-1 text-lg font-semibold">{exam.title}</h2>
            <p className="text-sm text-slate-500">{exam.code} · {exam.question_count} questions</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Questions attempted">
              <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {answered} attempted ({pct}%){acc !== null && ` · ${acc}% accuracy`}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <Suspense><Continue /></Suspense>
      <section className="space-y-3">
        <h1 className="text-2xl font-bold">Choose an exam</h1>
        <Suspense fallback={<p className="text-slate-500">Loading exams…</p>}><Exams /></Suspense>
      </section>
    </div>
  );
}
