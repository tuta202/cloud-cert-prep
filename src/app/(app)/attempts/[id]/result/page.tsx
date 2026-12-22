import { Suspense } from "react";
import { practiceScore } from "@/lib/score";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResultGrid, type ResultItem } from "@/components/exam-runner/result-grid";
import { WrongCallout, type OpenPractice } from "@/components/exam-runner/wrong-callout";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Results" };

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
    .select("id, mode, status, question_ids, started_at, submitted_at, correct_count, score_percent, exams(id, code, title, pass_percent)")
    .eq("id", id).maybeSingle();
  if (!a) notFound();
  if (a.status === "in_progress") redirect(`/attempts/${id}`);

  const exam = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { id: string; code: string; title: string; pass_percent: number };
  const rows: { question_id: string; selected: string[]; is_correct: boolean | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("attempt_answers").select("question_id, selected, is_correct")
      .eq("attempt_id", id).range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  // Bookmarks belong to the user and the question, so they look the same in every session.
  const marked = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("question_bookmarks").select("question_id").range(from, from + 999);
    (data ?? []).forEach((b) => marked.add(b.question_id));
    if (!data || data.length < 1000) break;
  }
  const byQ = new Map(rows.map((r) => [r.question_id, r]));
  // The whole exam's wrong questions, which is what "Practice them now" goes through. Without access to the exam there is no card.
  const { data: overview } = await supabase.rpc("get_exam_overview", { p_exam_id: exam.id });
  const toRedo = overview as { wrong: number; practice: OpenPractice } | null;
  const items: ResultItem[] = (a.question_ids as string[]).map((qid, i) => {
    const r = byQ.get(qid);
    const answered = !!r && r.selected.length > 0;
    return { index: i, status: !answered ? "unanswered" : r.is_correct ? "correct" : "wrong", bookmarked: marked.has(qid) };
  });
  const total = items.length;
  const correct = items.filter((i) => i.status === "correct").length;
  const wrong = items.filter((i) => i.status === "wrong").length;
  const unanswered = total - correct - wrong;
  // A practice set has no pass mark: its score is the share of the questions answered that are right (skipped ones do not count).
  const practice = a.mode === "practice";
  const score = practice ? practiceScore(correct, correct + wrong) : Number(a.score_percent ?? 0);
  const passed = score >= exam.pass_percent;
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
              {practice ? `${correct} of ${correct + wrong} answered correct${unanswered ? ` · ${unanswered} skipped` : ""}` : `${correct} of ${total} correct · ${fmt(taken)} · pass mark ${exam.pass_percent}%`}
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

      {toRedo && <WrongCallout examId={exam.id} code={exam.code} wrong={toRedo.wrong} open={toRedo.practice} hint="From all your sessions of this exam. Answer one right and it leaves the list." />}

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
