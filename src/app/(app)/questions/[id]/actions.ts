"use server";

import { createClient } from "@/lib/supabase/server";

/** The solution of one question. The database only allows it for questions the user has a note on. */
export async function revealQuestion(questionId: string): Promise<{ correct_answers: string[]; explanation: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_question", { p_question_id: questionId });
  const r = data?.[0];
  return error || !r ? null : { correct_answers: r.correct_answers, explanation: r.explanation ?? "" };
}

/** Save (or, when empty, delete) the user's note. Returns an error message, or null when it worked. */
export async function saveQuestionNote(questionId: string, content: string): Promise<string | null> {
  if (content.length > 5000) return "The note is too long.";
  const supabase = await createClient();
  const { error } =
    content.trim() === ""
      ? await supabase.from("question_notes").delete().eq("question_id", questionId)
      : await supabase.from("question_notes").upsert({ question_id: questionId, content, updated_at: new Date().toISOString() }, { onConflict: "user_id,question_id" });
  return error ? error.message : null;
}
