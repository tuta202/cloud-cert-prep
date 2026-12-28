import { Suspense } from "react";
import { connection } from "next/server";
import Form from "next/form";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { ExamExport } from "@/components/flashcards/export-buttons";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { Exam } from "@/types/db";

export const metadata = { title: "Flashcards" };

async function ExamDeck({ exam }: { exam: Exam }) {
  const supabase = await createClient();
  const count = (table: "user_question_progress" | "question_bookmarks") => {
    const q = supabase.from(table).select("question_id, questions!inner(exam_id, needs_review)", { count: "exact", head: true }).eq("questions.exam_id", exam.id).eq("questions.needs_review", false);
    return table === "user_question_progress" ? q.eq("last_correct", false) : q;
  };
  const [wrong, marked] = await Promise.all([count("user_question_progress"), count("question_bookmarks")]);
  const href = `/flashcards/exam/${encodeURIComponent(exam.code)}`;
  const pools = [
    { source: "wrong", label: "Wrong last time", n: wrong.count ?? 0 },
    { source: "bookmarked", label: "Bookmarked", n: marked.count ?? 0 },
  ];

  return (
    <Card className="space-y-4 p-5">
      <div>
        <p className="text-card font-semibold">{exam.title}</p>
        <p className="text-label text-fg-muted">{exam.code}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {pools.map((p) =>
          p.n > 0 ? (
            <Link key={p.source} href={`${href}?source=${p.source}`} className={buttonClass({})}>
              {p.label} · {p.n}
            </Link>
          ) : (
            <Button key={p.source} variant="secondary" disabled>
              {p.label} · 0
            </Button>
          ),
        )}
      </div>
      <Form action={href} className="flex flex-wrap items-center gap-2 text-meta">
        <input type="hidden" name="source" value="range" />
        <span>Questions</span>
        <span className="w-24">
          <Input name="from" type="number" min={1} defaultValue={1} aria-label={`${exam.code}: from question`} />
        </span>
        <span>to</span>
        <span className="w-24">
          <Input name="to" type="number" min={1} defaultValue={Math.min(100, exam.question_count)} aria-label={`${exam.code}: to question`} />
        </span>
        <Button type="submit" variant="secondary">
          Study range
        </Button>
      </Form>
      <div className="space-y-2 border-t border-border-subtle pt-3">
        <p className="text-label text-fg-muted">Take your wrong and bookmarked questions to another app:</p>
        <ExamExport examId={exam.id} code={exam.code} />
      </div>
    </Card>
  );
}

async function Decks() {
  await connection(); // per-person data follows
  const supabase = await createClient();
  const [exams, access, decks] = await Promise.all([
    getExams(),
    getMyAccess(),
    supabase.from("decks").select("id, name, card_count, created_at").order("created_at", { ascending: false }),
  ]);
  if (decks.error) throw new Error(`Could not load your decks: ${decks.error.message}`);
  const mine = allowedExams(access, exams);
  const importLink = (
    <Link href="/flashcards/import" className={buttonClass({ variant: "secondary" })}>
      Import a deck
    </Link>
  );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <SectionTitle action={importLink}>Your decks</SectionTitle>
        {decks.data.length === 0 ? (
          <Card className="p-8 text-center text-meta text-fg-muted">No deck yet. Import one from Quizlet, Anki or your own notes.</Card>
        ) : (
          <Card className="divide-y divide-border">
            {decks.data.map((d) => (
              <Link key={d.id} href={`/flashcards/deck/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-surface-2">
                <span className="min-w-0 truncate text-meta font-medium">{d.name}</span>
                <span className="shrink-0 text-label text-fg-muted tabular-nums">
                  {d.card_count} {d.card_count === 1 ? "card" : "cards"}
                </span>
              </Link>
            ))}
          </Card>
        )}
      </section>
      <section className="space-y-3">
        <SectionTitle>From your exams</SectionTitle>
        {mine.length === 0 ? (
          <Card className="p-8 text-center text-meta text-fg-muted">You do not have access to an exam yet.</Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {mine.map((e) => (
              <ExamDeck key={e.id} exam={e} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function FlashcardsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Flashcards" description="Turn a card, check yourself, go over the ones you missed." />
      <Suspense fallback={<div className="space-y-4" aria-busy="true" aria-label="Loading"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>}>
        <Decks />
      </Suspense>
    </div>
  );
}
