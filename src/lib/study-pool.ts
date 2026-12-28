/** Which questions of an exam go into a round of flashcards. Row level security decides what each query sees. */

import type { SupabaseClient } from "@supabase/supabase-js";

export type Source = "wrong" | "bookmarked" | "range";
export type PoolItem = { id: string; number: number };

type Row = { question_id: string; questions: { number: number } };
type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Every row of a query, past the API's limit of 1,000 a call. */
async function all<T>(page: (from: number, to: number) => Result): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(`Could not load the cards: ${error.message}`);
    rows.push(...(data as T[]));
    if ((data as T[]).length < 1000) return rows;
  }
}

/** The questions of one source, in question order. `range` applies to the source "range" only. */
export async function studyPool(db: SupabaseClient, examId: string, source: Source, range: { from: number; to: number } = { from: 1, to: 100_000 }): Promise<PoolItem[]> {
  if (source === "range") {
    return all<PoolItem>((a, b) => db.from("questions").select("id, number").eq("exam_id", examId).eq("needs_review", false).gte("number", range.from).lte("number", range.to).order("number").order("id").range(a, b));
  }
  const rows = await all<Row>((a, b) => {
    const table = db.from(source === "wrong" ? "user_question_progress" : "question_bookmarks").select("question_id, questions!inner(number, exam_id, needs_review)");
    const mine = table.eq("questions.exam_id", examId).eq("questions.needs_review", false);
    return (source === "wrong" ? mine.eq("last_correct", false) : mine).order("question_id").range(a, b);
  });
  return rows.map((r) => ({ id: r.question_id, number: r.questions.number })).sort((x, y) => x.number - y.number);
}
