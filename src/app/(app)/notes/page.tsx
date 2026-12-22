import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { EXAM_GRID } from "@/components/exam-card";
import { NotesExamCard } from "@/components/notes/notes-exam-card";
import { mergeSummaries, notesLabel, termsLabel } from "@/lib/my-notes";

export const metadata = { title: "My notes" };

async function Exams() {
  await connection();
  const supabase = await createClient();
  const [notes, terms] = await Promise.all([supabase.rpc("my_notes_summary"), supabase.rpc("my_terms_summary")]);
  const error = notes.error ?? terms.error;
  if (error) return <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load notes: {error.message}</p>;
  const exams = mergeSummaries(notes.data ?? [], terms.data ?? []);

  if (exams.length === 0) {
    return (
      <Card className="p-10 text-center">
        <p className="text-card font-semibold">No notes yet</p>
        <p className="mt-1 text-meta text-fg-muted">Write a note under any question while practicing, or select words in a question and add a note to them, and it will show up here, grouped by exam.</p>
        <Link href="/exams" className={buttonClass({ variant: "secondary", size: "sm", className: "mt-4" })}>Browse all exams</Link>
      </Card>
    );
  }

  const total = exams.reduce((n, e) => n + Number(e.note_count), 0);
  const termTotal = exams.reduce((n, e) => n + Number(e.term_count), 0);
  return (
    <div className="space-y-5">
      <p className="text-meta text-fg-muted">
        {[total > 0 || termTotal === 0 ? notesLabel(total) : "", termTotal > 0 ? termsLabel(termTotal) : ""].filter(Boolean).join(", ")} in {exams.length} {exams.length === 1 ? "exam" : "exams"}
      </p>
      <ul className={EXAM_GRID}>
        {exams.map((e, i) => (
          <li key={e.exam_id}>
            <NotesExamCard exam={e} index={i} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExamsSkeleton() {
  return (
    <div className={EXAM_GRID} aria-busy="true" aria-label="Loading notes">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
    </div>
  );
}

export default function NotesPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="My notes" description="Everything you have written down while studying, and the terms you looked up, grouped by exam." />
      <Suspense fallback={<ExamsSkeleton />}>
        <Exams />
      </Suspense>
    </div>
  );
}
