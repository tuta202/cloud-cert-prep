"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/admin-guard";
import { asSnapshot, sameContent } from "@/lib/question-diff";
import { prepareQuestion } from "@/lib/question-validation";

/**
 * Put a question back the way it was before one of its edits.
 *
 * It is an ordinary edit with the old content: the same rules run (`prepareQuestion`), `admin_update_question` checks the
 * caller is an administrator with their own session, and a new revision is written. So the history only grows, and a
 * restore can itself be undone. Results go back to the page as short codes, which the page turns into fixed sentences.
 */
export async function restoreRevision(formData: FormData) {
  const questionId = String(formData.get("questionId") ?? "");
  const revisionId = String(formData.get("revisionId") ?? "");
  if (!isUuid(questionId)) redirect("/admin/reports");
  const back = `/admin/questions/${questionId}/history`;
  if (!/^\d{1,18}$/.test(revisionId)) redirect(`${back}?error=missing`);

  const supabase = await createClient();
  const [{ data: revisions, error: listError }, { data: current }] = await Promise.all([
    supabase.rpc("admin_list_question_revisions", { p_question_id: questionId }),
    supabase.rpc("admin_get_question_for_edit", { p_question_id: questionId }),
  ]);
  if (listError || !Array.isArray(revisions)) redirect(`${back}?error=load`);

  const revision = (revisions as { id: number | string; before: unknown }[]).find((r) => String(r.id) === revisionId);
  const target = asSnapshot(revision?.before);
  if (!target) redirect(`${back}?error=missing`);

  const now = asSnapshot(current);
  if (now && sameContent(now, target)) redirect(`${back}?error=same`);

  // An early version may be one the import had flagged as invalid: it cannot be shown to learners, so it cannot be restored as is.
  const q = prepareQuestion(target);
  if (q.question_text === "" || q.problems.length > 0) redirect(`${back}?error=invalid`);

  const { error } = await supabase.rpc("admin_update_question", {
    p_question_id: questionId,
    p_text: q.question_text,
    p_options: q.options,
    p_correct: q.correct_answers,
    p_explanation: q.explanation,
  });
  if (error) redirect(`${back}?error=save`);

  updateTag("exams");
  revalidatePath("/", "layout");
  redirect(`${back}?restored=1`);
}
