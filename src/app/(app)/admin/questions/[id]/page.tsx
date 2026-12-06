import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { isUuid } from "@/lib/admin-guard";
import { isGrouped } from "@/lib/grouped";
import { hasLetterPrefixes } from "@/lib/question-validation";
import { safeReviewReturn } from "@/lib/review-queue";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";

export const metadata = { title: "Edit question" };

type Question = {
  id: string;
  exam_code: string;
  exam_title: string;
  number: number;
  source_id: string;
  question_text: string;
  options: string[];
  correct_answers: string[];
  explanation: string;
  is_active: boolean;
  needs_review: boolean;
  edited_at: string | null;
  edit_count: number;
  last_editor: string | null;
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> };

async function Edit({ params, searchParams }: Props) {
  await connection();
  await requireAdmin();
  const { id } = await params;
  const { returnTo: rawReturn } = await searchParams;
  if (!isUuid(id)) notFound();
  // Opened from the review queue: Cancel and Save lead back to it.
  const returnTo = safeReviewReturn(rawReturn);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_question_for_edit", { p_question_id: id });
  if (error || !data) notFound();
  const q = data as Question;
  const back = returnTo ?? `/admin/reports/${q.id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${q.exam_code} · question #${q.number}`}
        description={q.exam_title}
        actions={
          <>
            {q.edit_count > 0 && (
              <Link href={`/admin/questions/${q.id}/history`} className={buttonClass({ variant: "secondary" })}>
                History ({q.edit_count})
              </Link>
            )}
            <Link href={back} className={buttonClass({ variant: "secondary" })}>{returnTo ? "Back to review queue" : "Back to reports"}</Link>
          </>
        }
      />

      <Card className="space-y-2 p-4 text-meta sm:p-5">
        <p className="flex flex-wrap items-center gap-2">
          {q.needs_review && <Badge tone="warning">Hidden from learners: the source had a problem. Saving a valid question shows it again.</Badge>}
          {!q.is_active && <Badge tone="warning">Hidden: no longer in the question file</Badge>}
          {q.edited_at && (
            <Badge tone="info">
              Edited {q.edit_count} {q.edit_count === 1 ? "time" : "times"}, last by {q.last_editor ?? "an administrator"} on <LocalDateTime iso={q.edited_at} />
            </Badge>
          )}
        </p>
        <p className="text-fg-muted">
          Once saved here, this question belongs to the app: importing the question file will not change it (source id <code className="rounded bg-surface-2 px-1 py-0.5 font-medium text-fg">{q.source_id}</code>).
          Sessions already finished keep the score they got; a session still running is graded with the new answer. The question file itself is not updated.{q.edit_count > 0 && " Every edit is kept in the history, where an earlier version can be restored."}
        </p>
      </Card>

      <QuestionEditor
        id={q.id}
        questionText={q.question_text}
        options={q.options}
        correctAnswers={q.correct_answers}
        explanation={q.explanation}
        grouped={isGrouped(q.options)}
        prefixed={hasLetterPrefixes(q.options)}
        cancelHref={back}
        returnTo={returnTo ?? undefined}
      />
    </div>
  );
}

export default function EditQuestionPage(props: Props) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Edit question" /><Skeleton className="h-96 rounded-2xl" /></div>}>
      <Edit {...props} />
    </Suspense>
  );
}
