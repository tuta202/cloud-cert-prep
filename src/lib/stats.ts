import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Answered / correct / wrong question counts for one exam (from per-question progress). */
export async function getProgress(db: Db, examId: string) {
  const base = () =>
    db.from("user_question_progress").select("question_id, questions!inner(exam_id)", { count: "exact", head: true }).eq("questions.exam_id", examId);
  const [answered, correct] = await Promise.all([base(), base().eq("last_correct", true)]);
  const a = answered.count ?? 0;
  const c = correct.count ?? 0;
  return { answered: a, correct: c, wrong: a - c };
}

/** How many questions each practice pool would contain right now. */
export async function getPoolCounts(db: Db, examId: string) {
  const [avail, bookmarked, noted] = await Promise.all([
    db.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", examId),
    db.from("question_bookmarks").select("question_id, questions!inner(exam_id)", { count: "exact", head: true }).eq("questions.exam_id", examId),
    db.from("question_notes").select("question_id, questions!inner(exam_id)", { count: "exact", head: true }).eq("questions.exam_id", examId),
  ]);
  return { available: avail.count ?? 0, bookmarked: bookmarked.count ?? 0, noted: noted.count ?? 0 };
}
