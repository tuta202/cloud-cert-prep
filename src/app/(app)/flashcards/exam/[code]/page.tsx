import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { getMyAccess } from "@/lib/access";
import { ExamCards } from "@/components/flashcards/exam-cards";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { studyPool, type Source } from "@/lib/study-pool";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ source?: string; from?: string; to?: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const { code } = await params;
  return { title: `${decodeURIComponent(code)} flashcards` };
}

const number = (raw: string | undefined, fallback: number) => {
  const n = Math.round(Number(raw));
  return n >= 1 && n <= 100_000 ? n : fallback;
};

async function Round({ params, searchParams }: Props) {
  await connection();
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const exam = (await getExams()).find((e) => e.code === decodeURIComponent(code));
  if (!exam) notFound();
  if (!(await getMyAccess()).examIds.has(exam.id)) redirect(`/exams/${encodeURIComponent(exam.code)}`); // that page says why

  const source: Source = query.source === "wrong" || query.source === "bookmarked" ? query.source : "range";
  const [a, b] = [number(query.from, 1), number(query.to, 100_000)];
  const range = { from: Math.min(a, b), to: Math.max(a, b) };
  const items = await studyPool(await createClient(), exam.id, source, range);
  const what = source === "wrong" ? "wrong last time" : source === "bookmarked" ? "bookmarked" : items.length ? `questions ${items[0].number}–${items[items.length - 1].number}` : "no questions in that range";

  return (
    <div className="space-y-6">
      <PageHeader title="Flashcards" description={`${exam.title} · ${what}`} />
      {items.length === 0 ? (
        <Card className="space-y-4 p-8 text-center">
          <p className="text-meta text-fg-muted">There is no card here yet.</p>
          <Link href="/flashcards" className={buttonClass({ variant: "secondary" })}>
            Back to flashcards
          </Link>
        </Card>
      ) : (
        // another pool is another round: it starts from its first card
        <ExamCards key={`${exam.id}:${source}:${range.from}-${range.to}`} examId={exam.id} items={items} />
      )}
    </div>
  );
}

export default function ExamFlashcardsPage(props: Props) {
  return (
    <Suspense fallback={<div className="space-y-4" aria-busy="true" aria-label="Loading"><Skeleton className="h-8 w-56" /><Skeleton className="mx-auto h-96 max-w-3xl rounded-2xl" /></div>}>
      <Round {...props} />
    </Suspense>
  );
}
