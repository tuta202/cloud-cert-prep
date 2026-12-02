"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/admin-guard";
import { prepareQuestion } from "@/lib/question-validation";
import { safeReviewReturn } from "@/lib/review-queue";
import { letter } from "@/types/db";

export type EditQuestionState = { errors?: string[] };

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** "only 1 option(s)" -> "Only 1 option(s)." */
const sentence = (p: string) => p.charAt(0).toUpperCase() + p.slice(1) + ".";

/**
 * Save an edited question. The same rules the import applies (`prepareQuestion`) run first, so a question saved here is
 * always one learners can be shown. `admin_update_question` then checks that the caller is an administrator with their
 * own session and records the change, so no elevated key is involved.
 */
export async function saveQuestion(_prev: EditQuestionState, formData: FormData): Promise<EditQuestionState> {
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return { errors: ["That question was not found."] };

  const errors: string[] = [];
  let options: string[];
  let correct: string[];
  if (formData.get("mode") === "grouped") {
    options = lines(formData.get("rawOptions"));
    correct = lines(formData.get("rawCorrect"));
  } else {
    const texts = formData.getAll("option").map((o) => String(o).trim());
    if (texts.some((t) => t === "")) errors.push("Every option needs text.");
    // When the options carried their own letters ("A. ..."), keep that, renumbered for the new order.
    const prefixed = formData.get("prefixed") === "1";
    options = texts.map((t, i) => (prefixed ? `${letter(i)}. ${t}` : t));
    correct = formData.getAll("correct").map(String);
  }

  const q = prepareQuestion({
    question_text: String(formData.get("text") ?? ""),
    options,
    correct_answers: correct,
    explanation: String(formData.get("explanation") ?? ""),
  });
  if (q.question_text === "") errors.push("The question text is empty.");
  if (q.question_text.length > 20000 || q.explanation.length > 20000) errors.push("The text is too long.");
  errors.push(...q.problems.map(sentence));
  if (errors.length > 0) return { errors };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_question", {
    p_question_id: id,
    p_text: q.question_text,
    p_options: q.options,
    p_correct: q.correct_answers,
    p_explanation: q.explanation,
  });
  if (error) {
    return { errors: [error.code === "42501" ? "Only an administrator can edit questions." : "Could not save the question. Please try again."] };
  }

  // The exam's question count may have changed (a question hidden for a source error is visible now).
  updateTag("exams");
  revalidatePath("/", "layout");
  // Opened from the review queue: go back to it (the question has left it now). Otherwise to the report page.
  const returnTo = safeReviewReturn(String(formData.get("returnTo") ?? ""));
  redirect(returnTo ? `${returnTo}${returnTo.includes("?") ? "&" : "?"}saved=1` : `/admin/reports/${id}?saved=1`);
}
