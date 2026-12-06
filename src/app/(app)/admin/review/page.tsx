import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { clampPage, offsetOf, pageCount, parsePage } from "@/lib/paging";
import { REVIEW_PAGE_SIZE, reviewHref, reviewProblems, type ReviewItem } from "@/lib/review-queue";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportsTabs } from "@/components/admin/reports-tabs";
import { cn } from "@/lib/cn";

export const metadata = { title: "Needs review" };

type Result = { total: number; items: ReviewItem[]; exams: { code: string; title: string; count: number }[] };
type SearchParams = Promise<{ exam?: string; page?: string; saved?: string }>;

const chip = "rounded-lg px-2.5 py-1 text-label font-medium transition-colors";

/** Questions the import hid from learners because their source had a problem. Fixing one in the editor shows it again. */
async function Review({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  await requireAdmin();
  const { exam: rawExam, page: rawPage, saved } = await searchParams;
  const supabase = await createClient();
  const wanted = parsePage(rawPage);

  const load = (exam: string | null, page: number) =>
    supabase.rpc("admin_list_needs_review", { p_exam_code: exam, p_limit: REVIEW_PAGE_SIZE, p_offset: offsetOf(page, REVIEW_PAGE_SIZE) });

  // An exam code that is not in the list (a stale link) is ignored rather than showing an empty queue.
  let exam: string | null = rawExam ? rawExam.slice(0, 40) : null;
  let { data, error } = await load(exam, wanted);
  if (!error && exam && !(data as Result).exams.some((e) => e.code === exam)) {
    exam = null;
    ({ data, error } = await load(null, wanted));
  }
  if (error || !data) return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">Could not load the review queue.</p>;
  let result = data as Result;

  const allTotal = result.exams.reduce((n, e) => n + e.count, 0);
  const pages = pageCount(result.total, REVIEW_PAGE_SIZE);
  const page = clampPage(wanted, pages);
  if (page !== wanted) {
    const again = await load(exam, page);
    if (again.data) result = again.data as Result;
  }

  const here = reviewHref(exam, page);

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="Questions hidden from learners because the question file had a problem. Fix one and it is shown again." />

      {saved && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Question saved. It is visible to learners again.</p>}

      <ReportsTabs active="review" needsReview={allTotal} />

      {result.exams.length > 1 && (
        <nav aria-label="Filter by exam" className="flex flex-wrap gap-1">
          <Link href={reviewHref(null)} aria-current={!exam ? "page" : undefined} className={cn(chip, !exam ? "bg-brand-subtle text-brand-fg" : "bg-surface-2 text-fg-muted hover:text-fg")}>
            All ({allTotal.toLocaleString("en-US")})
          </Link>
          {result.exams.map((e) => (
            <Link key={e.code} href={reviewHref(e.code)} title={e.title} aria-current={exam === e.code ? "page" : undefined} className={cn(chip, exam === e.code ? "bg-brand-subtle text-brand-fg" : "bg-surface-2 text-fg-muted hover:text-fg")}>
              {e.code} ({e.count.toLocaleString("en-US")})
            </Link>
          ))}
        </nav>
      )}

      <Card className="overflow-hidden p-0">
        {result.items.length === 0 ? (
          <p className="p-8 text-center text-meta text-fg-muted">Nothing needs review.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {result.items.map((q) => {
              const problems = reviewProblems(q);
              return (
                <li key={q.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-meta font-semibold">
                      {q.exam_code} <span className="font-normal text-fg-muted">· question #{q.number}</span>
                    </p>
                    <p className="line-clamp-2 break-words text-meta text-fg-muted">{q.question_text}</p>
                    <p className="flex flex-wrap gap-1.5">
                      {problems.length > 0 ? problems.map((p) => <Badge key={p} tone="warning">{p.charAt(0).toUpperCase() + p.slice(1)}</Badge>) : <Badge tone="info">No problem found now: open and save it</Badge>}
                    </p>
                  </div>
                  <Link href={`/admin/questions/${q.id}?returnTo=${encodeURIComponent(here)}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    Edit question
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Pagination page={page} pages={pages} total={result.total} label="Review queue pages" href={(p) => reviewHref(exam, p)} />
    </div>
  );
}

export default function ReviewPage(props: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Reports" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <Review {...props} />
    </Suspense>
  );
}
