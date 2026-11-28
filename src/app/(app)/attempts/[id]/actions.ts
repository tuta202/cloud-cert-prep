"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Start a new practice session made of the questions the user got wrong or skipped in a finished attempt.
 * The list is read on the server (row level security limits it to the user's own attempt).
 */
export async function practiceMissed(formData: FormData) {
  const attemptId = String(formData.get("attemptId") ?? "");
  const supabase = await createClient();

  const { data: attempt } = await supabase.from("attempts").select("id, exam_id, question_ids, status, exams(code)").eq("id", attemptId).maybeSingle();
  if (!attempt || attempt.status === "in_progress") redirect("/dashboard");
  const exam = (Array.isArray(attempt.exams) ? attempt.exams[0] : attempt.exams) as { code: string };

  const { data: answers } = await supabase.from("attempt_answers").select("question_id, selected, is_correct").eq("attempt_id", attemptId).limit(2000);
  const rightIds = new Set((answers ?? []).filter((a) => a.is_correct === true).map((a) => a.question_id));
  const missed = (attempt.question_ids as string[]).filter((id) => !rightIds.has(id));
  if (missed.length === 0) redirect(`/exams/${exam.code}`);

  const { data: id, error } = await supabase.rpc("start_practice", {
    p_exam_id: attempt.exam_id,
    p_config: { source: "all", ids: missed },
  });
  if (error || !id) redirect(`/exams/${exam.code}?error=${encodeURIComponent(error?.message ?? "Could not start")}`);
  redirect(`/attempts/${id}`);
}
