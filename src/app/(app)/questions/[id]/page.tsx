import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { QuestionPreview } from "@/components/question-preview";
import { Skeleton } from "@/components/ui/skeleton";
import { QUESTION_COLUMNS, type Question } from "@/types/db";

async function QuestionPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select(`${QUESTION_COLUMNS}, exams(code, title)`).eq("id", id).maybeSingle();
  if (!data) notFound();
  const { exams, ...question } = data as unknown as Question & { exams: { code: string; title: string } | { code: string; title: string }[] };
  const exam = Array.isArray(exams) ? exams[0] : exams;
  const { data: note } = await supabase.from("question_notes").select("content").eq("question_id", id).maybeSingle();

  return <QuestionPreview question={question} examTitle={exam.title} examCode={exam.code} initialNote={note?.content ?? ""} />;
}

export default function QuestionRoute(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-4 xl:grid xl:grid-cols-[minmax(0,60rem)_minmax(24rem,1fr)] xl:gap-8 xl:space-y-0" aria-busy="true"><Skeleton className="h-96 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>}>
      <QuestionPage {...props} />
    </Suspense>
  );
}
