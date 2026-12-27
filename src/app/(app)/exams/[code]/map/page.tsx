import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { getMyAccess } from "@/lib/access";
import { ProgressMap } from "@/components/progress-map/progress-map";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { blockState } from "@/lib/progress-map";

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params) {
  const { code } = await params;
  return { title: `${decodeURIComponent(code)} progress map` };
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Every row of a query, past the API's limit of 1,000 per call. The pages that `expected` rows fill are asked for at once. */
async function all<T>(expected: number, page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const read = async (n: number) => {
    const { data, error } = await page(n * 1000, n * 1000 + 999);
    if (error || !data) throw new Error(`Could not load the map: ${error?.message ?? "no data"}`);
    return data;
  };
  const pages = await Promise.all(Array.from({ length: Math.max(1, Math.ceil(expected / 1000)) }, (_, n) => read(n)));
  // more rows than expected (the count of the exam was behind): go on one page at a time
  while (pages[pages.length - 1].length === 1000) pages.push(await read(pages.length));
  return pages.flat();
}

async function MapOfExam({ params }: Params) {
  await connection();
  const { code } = await params;
  const exam = (await getExams()).find((e) => e.code === decodeURIComponent(code));
  if (!exam) notFound();
  if (!(await getMyAccess()).examIds.has(exam.id)) redirect(`/exams/${encodeURIComponent(exam.code)}`); // that page says why

  const supabase = await createClient();
  // Row level security: only usable questions of exams this person may use, and only their own progress and sessions.
  const [questions, progress, session] = await Promise.all([
    all<{ id: string; number: number }>(exam.question_count, (from, to) => supabase.from("questions").select("id, number").eq("exam_id", exam.id).eq("needs_review", false).order("number").order("id").range(from, to)),
    all<{ question_id: string; last_correct: boolean | null }>(exam.question_count, (from, to) =>
      supabase.from("user_question_progress").select("question_id, last_correct, questions!inner(exam_id)").eq("questions.exam_id", exam.id).order("question_id").range(from, to)),
    supabase.from("attempts").select("id, question_ids, current_index").eq("exam_id", exam.id).eq("mode", "practice").eq("status", "in_progress").order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (session.error) throw new Error(`Could not load the map: ${session.error.message}`);

  const byQuestion = new Map(progress.map((p) => [p.question_id, p]));
  const ids = (session.data?.question_ids ?? []) as string[];
  const place = new Map(ids.map((id, i) => [id, i + 1]));

  return (
    <div className="space-y-6">
      <PageHeader title="Progress map" description={`${exam.title} · one block for each of its ${questions.length} questions`} />
      {questions.length === 0 ? (
        <Card className="p-8 text-center text-meta text-fg-muted">This exam has no questions yet.</Card>
      ) : (
        <ProgressMap
          examId={exam.id}
          code={exam.code}
          numbers={questions.map((q) => q.number)}
          states={questions.map((q) => blockState(byQuestion.get(q.id)))}
          positions={questions.map((q) => place.get(q.id) ?? null)}
          open={session.data ? { id: session.data.id, current_index: session.data.current_index, total: ids.length } : null}
        />
      )}
    </div>
  );
}

export default function ProgressMapPage(props: Params) {
  return (
    <Suspense fallback={<div className="space-y-4" aria-busy="true" aria-label="Loading"><Skeleton className="h-8 w-56" /><Skeleton className="h-[62dvh] rounded-2xl" /></div>}>
      <MapOfExam {...props} />
    </Suspense>
  );
}
