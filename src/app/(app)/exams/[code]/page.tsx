import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getPoolCounts, getProgress } from "@/lib/stats";
import type { Exam } from "@/types/db";
import { TimedSetup } from "@/components/exam-runner/timed-setup";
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

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-blue-600 hover:underline">← All exams</Link>
      <div>
        <h1 className="text-2xl font-bold">{exam.title}</h1>
        <p className="text-slate-500">{exam.code} · {exam.question_count} questions</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      <dl className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        {[
          ["Attempted", `${progress.answered}/${pools.available}`, ""],
          ["Accuracy", accuracy === null ? "–" : `${accuracy}%`, ""],
          ["Wrong last time", String(progress.wrong), "text-red-600"],
          ["Not answered", String(unanswered), "text-slate-600 dark:text-slate-300"],
        ].map(([label, value, cls]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className={`text-xl font-bold ${cls}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Practice</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            No timer. Check each answer, read the explanation, and keep personal notes.
          </p>
          {open && (
            <Link href={`/attempts/${open.id}`} className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700">
              Continue · question {open.current_index + 1}/{(open.question_ids as string[]).length}{openSource !== "all" ? ` (${openSource})` : ""}
            </Link>
          )}
          <form action={startPractice} className="mt-4 space-y-3">
            <input type="hidden" name="examId" value={exam.id} />
            <input type="hidden" name="code" value={exam.code} />
            <label className="block space-y-1 text-sm font-medium">{open ? "Or start a new session with" : "Practice with"}
              <select name="source" defaultValue="all" className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-base dark:border-slate-700 dark:bg-slate-950">
                {poolOptions.map((o) => (
                  <option key={o.value} value={o.value} disabled={o.n === 0}>{o.label} ({o.n})</option>
                ))}
              </select>
            </label>
            <button className={`min-h-11 w-full rounded-xl px-5 font-semibold ${open ? "border border-slate-300 dark:border-slate-700" : "bg-blue-600 text-white hover:bg-blue-700"}`}>
              {open ? "Start new session" : "Start practice"}
            </button>
            {open && <p className="text-xs text-slate-500">A new session replaces the one in progress. Your per-question history is kept.</p>}
          </form>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Timed mock exam</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pass mark {exam.pass_percent}%. Pick a preset or set your own length and time.
          </p>
          {openTimed && (
            <Link href={`/attempts/${openTimed.id}`} className="mt-3 flex min-h-11 items-center justify-center rounded-xl border-2 border-amber-400 bg-amber-50 px-4 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              Resume exam in progress →
            </Link>
          )}
          <TimedSetup examId={exam.id} code={exam.code} defaultTotal={exam.default_question_total} defaultMinutes={exam.default_duration_min} available={exam.question_count} />
        </section>
      </div>

      {history && history.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Recent timed exams</h2>
          <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {history.map((h) => (
              <li key={h.id}>
                <Link href={`/attempts/${h.id}/result`} className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <span className="text-sm">
                    {h.submitted_at ? new Date(h.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                    <span className="text-slate-500"> · {h.correct_count}/{(h.question_ids as string[]).length}</span>
                  </span>
                  <span className={`font-bold ${Number(h.score_percent) >= exam.pass_percent ? "text-emerald-600" : "text-red-600"}`}>{Number(h.score_percent)}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function ExamPage(props: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <ExamDetail {...props} />
    </Suspense>
  );
}
