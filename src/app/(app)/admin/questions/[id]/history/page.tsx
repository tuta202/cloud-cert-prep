import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { isUuid } from "@/lib/admin-guard";
import { asSnapshot, changedFields } from "@/lib/question-diff";
import { clampPage, offsetOf, pageCount, parsePage } from "@/lib/paging";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { FlashMessage } from "@/components/ui/flash-message";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";
import { restoreRevision } from "./actions";

export const metadata = { title: "Question history" };

type Revision = { id: number; edited_at: string; editor_email: string | null; before: unknown; after: unknown };
type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; restored?: string; page?: string }> };

const PAGE_SIZE = 20;

const ERRORS: Record<string, string> = {
  load: "Could not load the history. Please try again.",
  missing: "That version was not found.",
  same: "The question is already the way it was before that edit.",
  invalid: "That version cannot be restored as it is: it was not a complete question (for example, it had no correct answer). Use Edit question to rebuild it.",
  save: "Could not restore the question. Please try again.",
};

async function History({ params, searchParams }: Params) {
  await connection();
  await requireAdmin();
  const { id } = await params;
  const { error, restored, page: rawPage } = await searchParams;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const wanted = parsePage(rawPage);
  const [{ data: question }, first] = await Promise.all([
    supabase.rpc("admin_get_question_for_edit", { p_question_id: id }),
    supabase.rpc("admin_list_question_revisions_page", { p_question_id: id, p_limit: PAGE_SIZE, p_offset: offsetOf(wanted, PAGE_SIZE) }),
  ]);
  if (!question) notFound();
  const q = question as { exam_code: string; exam_title: string; number: number };
  let result = first.data as { total: number; items: Revision[] } | null;
  const listError = first.error;
  const total = result?.total ?? 0;
  const pages = pageCount(total, PAGE_SIZE);
  // A link to a page past the end (rows were removed since): show the last page instead.
  const page = clampPage(wanted, pages);
  if (page !== wanted && !listError) {
    const { data } = await supabase.rpc("admin_list_question_revisions_page", { p_question_id: id, p_limit: PAGE_SIZE, p_offset: offsetOf(page, PAGE_SIZE) });
    result = data as { total: number; items: Revision[] } | null;
  }
  const list = result?.items ?? [];
  const firstIndex = offsetOf(page, PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`History · ${q.exam_code} · question #${q.number}`}
        description={q.exam_title}
        actions={<Link href={`/admin/questions/${id}`} className={buttonClass({ variant: "secondary" })}>Back to editor</Link>}
      />

      {error && <FlashMessage message={ERRORS[error] ?? "Something went wrong."} />}
      {listError && <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">{ERRORS.load}</p>}
      {restored && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Version restored. It is saved as a new edit, so you can undo it too.</p>}

      {list.length === 0 && !listError ? (
        <Card className="p-8 text-center text-meta text-fg-muted">No edits yet. This question is still the way it was imported.</Card>
      ) : (
        <ol className="space-y-4">
          {list.map((r, i) => {
            const before = asSnapshot(r.before);
            const after = asSnapshot(r.after);
            const changes = before && after ? changedFields(before, after) : [];
            return (
              <li key={r.id}>
                <Card className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-card font-semibold">
                      <LocalDateTime iso={r.edited_at} />
                    </h2>
                    <span className="text-meta text-fg-muted">by {r.editor_email ?? "an administrator"}</span>
                    {firstIndex + i === 0 && <Badge tone="info">Latest edit</Badge>}
                  </div>

                  {!before || !after ? (
                    <p className="text-meta text-fg-muted">This edit cannot be shown.</p>
                  ) : changes.length === 0 ? (
                    <p className="text-meta text-fg-muted">Saved without changing anything.</p>
                  ) : (
                    <ul className="space-y-4">
                      {changes.map((c) => (
                        <li key={c.field} className="space-y-1.5">
                          <h3 className="text-meta font-semibold">{c.label}</h3>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <p className="mb-1 text-label font-medium uppercase tracking-wide text-fg-muted">Before</p>
                              <pre className="whitespace-pre-wrap break-words rounded-lg bg-danger-subtle p-3 font-sans text-meta text-danger-fg">{c.before || "(empty)"}</pre>
                            </div>
                            <div>
                              <p className="mb-1 text-label font-medium uppercase tracking-wide text-fg-muted">After</p>
                              <pre className="whitespace-pre-wrap break-words rounded-lg bg-success-subtle p-3 font-sans text-meta text-success-fg">{c.after || "(empty)"}</pre>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {before && (
                    <form action={restoreRevision}>
                      <input type="hidden" name="questionId" value={id} />
                      <input type="hidden" name="revisionId" value={String(r.id)} />
                      <ConfirmSubmit
                        variant="secondary"
                        size="sm"
                        title="Restore this version?"
                        description="The question goes back to how it was before this edit, and every later edit is undone. This is saved as a new edit, so you can undo it too. Sessions already finished keep the score they got."
                        confirmLabel="Restore"
                      >
                        Restore the version before this edit
                      </ConfirmSubmit>
                    </form>
                  )}
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <Pagination page={page} pages={pages} total={total} label="History pages" href={(p) => (p > 1 ? `/admin/questions/${id}/history?page=${p}` : `/admin/questions/${id}/history`)} />
    </div>
  );
}

export default function HistoryPage(props: Params) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="History" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <History {...props} />
    </Suspense>
  );
}
