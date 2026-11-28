import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResultGrid, type ResultItem } from "@/components/exam-runner/result-grid";

function fmt(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
}

async function Result({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("attempts")
    .select("id, mode, status, question_ids, started_at, submitted_at, correct_count, score_percent, exams(code, title, pass_percent)")
    .eq("id", id).maybeSingle();
  if (!a) notFound();
  if (a.status === "in_progress") redirect(`/attempts/${id}`);

  const exam = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { code: string; title: string; pass_percent: number };
  const rows: { question_id: string; selected: string[]; is_correct: boolean | null; flagged: boolean }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("attempt_answers").select("question_id, selected, is_correct, flagged")
      .eq("attempt_id", id).range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const byQ = new Map(rows.map((r) => [r.question_id, r]));
  const items: ResultItem[] = (a.question_ids as string[]).map((qid, i) => {
    const r = byQ.get(qid);
    const answered = !!r && r.selected.length > 0;
    return { index: i, status: !answered ? "unanswered" : r.is_correct ? "correct" : "wrong", flagged: !!r?.flagged };
  });
  const total = items.length;
  const correct = items.filter((i) => i.status === "correct").length;
  const wrong = items.filter((i) => i.status === "wrong").length;
  const unanswered = total - correct - wrong;
  const score = Number(a.score_percent ?? 0);
  const passed = score >= exam.pass_percent;
  const taken = a.submitted_at ? Math.round((Date.parse(a.submitted_at) - Date.parse(a.started_at)) / 1000) : 0;

  return (
    <div className="space-y-6">
      <Link href={`/exams/${exam.code}`} className="text-sm text-blue-600 hover:underline">← {exam.title}</Link>
      <section className={`rounded-2xl border p-6 text-center ${passed ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950" : "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950"}`}>
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {a.status === "expired" ? "Time expired · " : ""}{passed ? "Passed" : "Not passed"} (pass mark {exam.pass_percent}%)
        </p>
        <p className="mt-1 text-5xl font-bold">{score}%</p>
        <p className="mt-2 text-slate-600 dark:text-slate-300">{correct} of {total} correct · {fmt(taken)}</p>
      </section>
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"><dt className="text-xs text-slate-500">Correct</dt><dd className="text-xl font-bold text-emerald-600">{correct}</dd></div>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"><dt className="text-xs text-slate-500">Wrong</dt><dd className="text-xl font-bold text-red-600">{wrong}</dd></div>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"><dt className="text-xs text-slate-500">Unanswered</dt><dd className="text-xl font-bold text-slate-600">{unanswered}</dd></div>
      </dl>
      <ResultGrid attemptId={id} items={items} />
    </div>
  );
}

export default function ResultPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <Result {...props} />
    </Suspense>
  );
}
