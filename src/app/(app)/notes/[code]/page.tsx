import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { providerLabel } from "@/lib/providers";
import { clampPage, offsetOf, pageCount, parsePage } from "@/lib/paging";
import { NOTES_PER_PAGE, examNotesHref, notesLabel, plainText, type NoteRow } from "@/lib/my-notes";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `My notes · ${decodeURIComponent(code)}` };
}

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ page?: string }> };

/** The notes of one exam, in question order, a page at a time. */
async function ExamNotes({ params, searchParams }: Props) {
  await connection();
  const code = decodeURIComponent((await params).code);
  const wanted = parsePage((await searchParams).page);

  const exam = allowedExams(await getMyAccess(), await getExams()).find((e) => e.code === code);
  if (!exam) notFound();

  const supabase = await createClient();
  const load = (page: number) => supabase.rpc("list_my_notes", { p_exam_code: exam.code, p_limit: NOTES_PER_PAGE, p_offset: offsetOf(page, NOTES_PER_PAGE) });

  const first = await load(wanted);
  if (first.error) return <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">Could not load notes: {first.error.message}</p>;
  let rows = (first.data ?? []) as NoteRow[];
  let page = wanted;

  // A link to a page past the end (notes were deleted since): show the last page instead. A page past the end has no rows and so no
  // total, hence the extra read of page 1.
  if (rows.length === 0 && wanted > 1) {
    const head = await load(1);
    const headRows = (head.data ?? []) as NoteRow[];
    if (head.error || headRows.length === 0) notFound();
    page = clampPage(wanted, pageCount(Number(headRows[0].total), NOTES_PER_PAGE));
    rows = page === 1 ? headRows : (((await load(page)).data ?? []) as NoteRow[]);
  }
  if (rows.length === 0) notFound(); // no notes in this exam

  const total = Number(rows[0].total);
  const pages = pageCount(total, NOTES_PER_PAGE);

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.title}
        description={`${notesLabel(total)} · ${providerLabel(exam.provider)} · ${exam.code}`}
        actions={<Link href={`/exams/${exam.code}`} className={buttonClass({ variant: "secondary" })}>Open exam</Link>}
      />

      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((n) => (
          <li key={n.question_id}>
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
              <p className="whitespace-pre-wrap break-words rounded-lg bg-warning-subtle p-3 text-meta text-fg">{n.content}</p>
            </Card>
          </li>
        ))}
      </ul>

      <Pagination page={page} pages={pages} total={total} label="Notes pages" href={(p) => examNotesHref(exam.code, p)} />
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
