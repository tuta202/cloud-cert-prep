import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResultGrid, type ResultItem } from "@/components/exam-runner/result-grid";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { practiceMissed } from "../actions";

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
  // Bookmarks are per user and question (the same list the practice pool uses); older exams also kept a per-exam flag.
  const marked = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("question_bookmarks").select("question_id").range(from, from + 999);
    (data ?? []).forEach((b) => marked.add(b.question_id));
    if (!data || data.length < 1000) break;
  }
  const byQ = new Map(rows.map((r) => [r.question_id, r]));
  const items: ResultItem[] = (a.question_ids as string[]).map((qid, i) => {
    const r = byQ.get(qid);
    const answered = !!r && r.selected.length > 0;
    return { index: i, status: !answered ? "unanswered" : r.is_correct ? "correct" : "wrong", flagged: !!r?.flagged || marked.has(qid) };
  });
  const total = items.length;
  const correct = items.filter((i) => i.status === "correct").length;
  const wrong = items.filter((i) => i.status === "wrong").length;
  const unanswered = total - correct - wrong;
  // A practice set has no pass mark: its score is simply correct answers out of the set size.
  const practice = a.mode === "practice";
  const score = practice ? (total ? Math.round((100 * correct) / total) : 0) : Number(a.score_percent ?? 0);
  const passed = score >= exam.pass_percent;
  const missed = total - correct;
  const taken = a.submitted_at ? Math.round((Date.parse(a.submitted_at) - Date.parse(a.started_at)) / 1000) : 0;

  const tiles = [
    { label: "Correct", value: correct, tone: "text-success-fg" },
    { label: "Wrong", value: wrong, tone: "text-danger-fg" },
    { label: practice ? "Skipped" : "Unanswered", value: unanswered, tone: "text-fg" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={practice ? "Session summary" : "Exam results"}
        description={practice ? `${exam.title} · ${total} question${total === 1 ? "" : "s"}` : `${exam.title} · ${a.status === "expired" ? "time expired" : "submitted"}`}
        actions={
          <Link href={`/exams/${exam.code}`} className={buttonClass({ variant: "secondary" })}>
            Back to exam
          </Link>
        }
      />

      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            {!practice && <Badge tone={passed ? "success" : "danger"}>{passed ? "Passed" : "Not passed"}</Badge>}
            <p className="text-5xl font-semibold tracking-tight tabular-nums">{score}%</p>
            <p className="text-meta text-fg-muted">
              {practice ? `${correct} of ${total} correct` : `${correct} of ${total} correct · ${fmt(taken)} · pass mark ${exam.pass_percent}%`}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-3 sm:min-w-80">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl bg-surface-2 px-3 py-3 text-center">
                <dt className="text-label text-fg-muted">{t.label}</dt>
                <dd className={`text-xl font-semibold tabular-nums ${t.tone}`}>{t.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      {practice && (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-meta text-fg-muted">
            {missed > 0
              ? `${missed} question${missed === 1 ? "" : "s"} to revisit. Practice them again while the answers are fresh.`
              : "You answered every question correctly. Start another set to keep the streak going."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {missed > 0 && (
              <form action={practiceMissed}>
                <input type="hidden" name="attemptId" value={id} />
                <button className={buttonClass({ className: "w-full sm:w-auto" })}>Practice {missed} missed</button>
              </form>
            )}
            <Link href={`/exams/${exam.code}`} className={buttonClass({ variant: missed > 0 ? "secondary" : "primary", className: "w-full sm:w-auto" })}>
              New session
            </Link>
          </div>
        </Card>
      )}

      <section className="space-y-3">
        <SectionTitle>Review questions</SectionTitle>
        <ResultGrid attemptId={id} items={items} filters={practice ? ["all", "wrong", "unanswered", "correct"] : undefined} />
      </section>
    </div>
  );
}

export default function ResultPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><Skeleton className="h-9 w-64" /><Skeleton className="h-40 rounded-xl" /></div>}>
      <Result {...props} />
    </Suspense>
  );
}
