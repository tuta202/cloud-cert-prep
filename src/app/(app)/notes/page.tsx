import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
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

async function Notes() {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("question_notes")
    .select("question_id, content, updated_at, questions!inner(number, question_text, exams!inner(code, title))")
    .order("updated_at", { ascending: false }).limit(100);
  if (error) return <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load notes: {error.message}</p>;
  const notes = (data ?? []) as unknown as NoteRow[];

  return (
    <div className="space-y-5">
      {notes.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-card font-semibold">No notes yet</p>
          <p className="mt-1 text-meta text-fg-muted">Write a note under any question while practicing and it will show up here.</p>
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
                    <Link href={`/questions/${n.question_id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                      Open
                    </Link>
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

export default function NotesPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="My notes" description="Everything you have written down while studying, in one place." />
      <Suspense fallback={<NotesSkeleton />}>
        <Notes />
      </Suspense>
    </div>
  );
}
