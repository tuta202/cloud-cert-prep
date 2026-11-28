import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { openQuestion } from "./actions";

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
  if (error) return <p role="alert" className="text-red-600">Could not load notes: {error.message}</p>;
  const notes = (data ?? []) as unknown as NoteRow[];

  return (
    <>
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={term} placeholder="Search my notes…" aria-label="Search notes"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900" />
        <button className="rounded-xl bg-slate-900 px-5 font-semibold text-white dark:bg-slate-100 dark:text-slate-900">Search</button>
      </form>

      {notes.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">{term ? "No notes match your search." : "You have no notes yet. Write one under any question while practicing."}</p>
      ) : (
        <ul className="space-y-3">
          {notes.map((n) => {
            const exam = Array.isArray(n.questions.exams) ? n.questions.exams[0] : n.questions.exams;
            return (
              <li key={n.question_id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">{exam.code} · #{n.questions.number}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{plain(n.questions.question_text)}</p>
                  </div>
                  <form action={openQuestion}>
                    <input type="hidden" name="questionId" value={n.question_id} />
                    <button className="min-h-9 shrink-0 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Open</button>
                  </form>
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{n.content}</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default function NotesPage(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My notes</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Notes {...props} />
      </Suspense>
    </div>
  );
}
