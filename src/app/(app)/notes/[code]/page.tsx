import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { providerLabel } from "@/lib/providers";
import { clampPage, offsetOf, pageCount, parsePage } from "@/lib/paging";
import { NOTES_PER_PAGE, examNotesHref, notesLabel, parseTab, plainText, termsLabel, type NoteRow, type NotesTab, type TermRow } from "@/lib/my-notes";
import { NoteText } from "@/components/note-text";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `My notes · ${decodeURIComponent(code)}` };
}

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ page?: string; tab?: string }> };

const problem = (message: string) => <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load notes: {message}</p>;

function Tabs({ code, tab, notes, terms }: { code: string; tab: NotesTab; notes: number; terms: number }) {
  const item = (to: NotesTab, label: string) => (
    <Link
      href={examNotesHref(code, 1, to)}
      aria-current={tab === to ? "page" : undefined}
      className={cn("inline-flex min-h-10 items-center rounded-lg px-3.5 text-meta font-medium transition-colors", tab === to ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg")}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Kinds of notes" className="flex gap-2">
      {item("notes", `Notes · ${notes.toLocaleString("en-US")}`)}
      {item("terms", `Terms · ${terms.toLocaleString("en-US")}`)}
    </nav>
  );
}

async function ExamNotes({ params, searchParams }: Props) {
  await connection();
  const code = decodeURIComponent((await params).code);
  const query = await searchParams;
  const wanted = parsePage(query.page);

  const exam = allowedExams(await getMyAccess(), await getExams()).find((e) => e.code === code);
  if (!exam) notFound();

  const supabase = await createClient();
  const [noteSummary, termSummary] = await Promise.all([supabase.rpc("my_notes_summary"), supabase.rpc("my_terms_summary")]);
  if (noteSummary.error || termSummary.error) return problem((noteSummary.error ?? termSummary.error)?.message ?? "");
  const noteCount = Number(noteSummary.data?.find((e: { exam_id: string }) => e.exam_id === exam.id)?.note_count ?? 0);
  const termCount = Number(termSummary.data?.find((e: { exam_id: string }) => e.exam_id === exam.id)?.term_count ?? 0);
  if (noteCount === 0 && termCount === 0) notFound(); // nothing written in this exam

  // The tab asked for, or the other one when this has nothing (a link to terms that were all taken off).
  const asked = parseTab(query.tab);
  const tab: NotesTab = asked === "terms" ? (termCount > 0 ? "terms" : "notes") : noteCount > 0 ? "notes" : "terms";
  const total = tab === "terms" ? termCount : noteCount;
  const pages = pageCount(total, NOTES_PER_PAGE);
  const page = clampPage(wanted, pages);
  const load = (n: number) => supabase.rpc(tab === "terms" ? "list_my_terms" : "list_my_notes", { p_exam_code: exam.code, p_limit: NOTES_PER_PAGE, p_offset: offsetOf(n, NOTES_PER_PAGE) });
  const got = await load(page);
  if (got.error) return problem(got.error.message);
  const rows = (got.data ?? []) as (NoteRow | TermRow)[];

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.title}
        description={`${[noteCount > 0 ? notesLabel(noteCount) : "", termCount > 0 ? termsLabel(termCount) : ""].filter(Boolean).join(" · ")} · ${providerLabel(exam.provider)} · ${exam.code}`}
        actions={<Link href={`/exams/${exam.code}`} className={buttonClass({ variant: "secondary" })}>Open exam</Link>}
      />
      {noteCount > 0 && termCount > 0 && <Tabs code={exam.code} tab={tab} notes={noteCount} terms={termCount} />}

      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((n) => {
          const term = tab === "terms" ? (n as TermRow) : null;
          return (
            <li key={term ? `${n.question_id}:${term.quote}:${term.note}` : n.question_id}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-label font-medium text-fg">Question #{n.number}</p>
                    <p className="line-clamp-2 text-meta text-fg-muted">{plainText(n.question_text)}</p>
                  </div>
                  <Link href={`/questions/${n.question_id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    Open
                  </Link>
                </div>
                {term ? (
                  <div className="space-y-2 rounded-lg bg-warning-subtle p-3 text-meta text-fg">
                    <p className="font-semibold">
                      “{term.quote}”<span className="ml-2 text-label font-normal text-fg-muted">{term.region === "e" ? "in the explanation" : "in the question"}</span>
                    </p>
                    <NoteText text={term.note} />
                  </div>
                ) : (
                  <NoteText text={(n as NoteRow).content} className="rounded-lg bg-warning-subtle p-3 text-meta" />
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      <Pagination page={page} pages={pages} total={total} label="Notes pages" href={(p) => examNotesHref(exam.code, p, tab)} />
    </div>
  );
}

export default function ExamNotesPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6" aria-busy="true" aria-label="Loading notes">
          <PageHeader title="Notes" />
          <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
        </div>
      }
    >
      <ExamNotes {...props} />
    </Suspense>
  );
}
