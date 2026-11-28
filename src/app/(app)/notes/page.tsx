import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { openQuestion } from "./actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

type NoteRow = {
  question_id: string;
  content: string;
  updated_at: string;
  questions: { number: number; question_text: string; exams: { code: string; title: string } | { code: string; title: string }[] };
};

const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();

async function Notes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await connection();
  const { q } = await searchParams;
  const term = (q ?? "").trim().slice(0, 100);
  const supabase = await createClient();

  let query = supabase
    .from("question_notes")
    .select("question_id, content, updated_at, questions!inner(number, question_text, exams!inner(code, title))")
    .order("updated_at", { ascending: false }).limit(100);
  if (term) query = query.ilike("content", `%${term.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error } = await query;
  if (error) return <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load notes: {error.message}</p>;
  const notes = (data ?? []) as unknown as NoteRow[];

  return (
    <div className="space-y-5">
      {term && (
        <div className="flex flex-wrap items-center gap-3 text-meta">
          <span className="text-fg-muted">
            {notes.length} {notes.length === 1 ? "note" : "notes"} matching
          </span>
          <span className="rounded-full bg-surface-2 px-3 py-1 font-medium">{term}</span>
          <Link href="/notes" className="font-medium text-fg underline underline-offset-4 hover:no-underline">Clear search</Link>
        </div>
      )}

      {notes.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-card font-semibold">{term ? "No notes match your search" : "No notes yet"}</p>
          <p className="mt-1 text-meta text-fg-muted">
            {term ? "Try a different keyword." : "Write a note under any question while practicing and it will show up here."}
          </p>
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {notes.map((n) => {
            const exam = Array.isArray(n.questions.exams) ? n.questions.exams[0] : n.questions.exams;
            return (
              <li key={n.question_id}>
                <Card className="flex h-full flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge tone="brand">{exam.code}</Badge>
                        <span className="text-label text-fg-muted">Question #{n.questions.number}</span>
                      </div>
                      <p className="line-clamp-2 text-meta text-fg-muted">{plain(n.questions.question_text)}</p>
                    </div>
                    <form action={openQuestion}>
                      <input type="hidden" name="questionId" value={n.question_id} />
                      <Button variant="secondary" size="sm">Open</Button>
                    </form>
                  </div>
                  <p className="whitespace-pre-wrap break-words rounded-lg bg-warning-subtle p-3 text-meta text-fg">{n.content}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function NotesSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading notes">
      <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
    </div>
  );
}

export default function NotesPage(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <div className="space-y-6">
      <PageHeader title="My notes" description="Everything you have written down while studying, in one place." />
      <Suspense fallback={<NotesSkeleton />}>
        <Notes {...props} />
      </Suspense>
    </div>
  );
}
