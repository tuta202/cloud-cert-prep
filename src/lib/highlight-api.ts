import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_HIGHLIGHTS, cleanNote, parseHighlightList, type Highlight } from "@/lib/highlights";

/** The browser's own session talks to the database: row level security and the three functions decide whose highlights these are. */
type Db = SupabaseClient;

/** The learner's highlights of one question, or null when they could not be read. */
export async function loadHighlights(db: Db, questionId: string): Promise<Highlight[] | null> {
  const { data, error } = await db.from("question_highlights").select("items").eq("question_id", questionId).maybeSingle();
  return error ? null : parseHighlightList(data?.items);
}

const FAILED = "Could not save the highlight, so it was taken off. Try again.";

/** Each returns an error message for the learner, or null when it worked. */
export async function saveHighlights(db: Db, questionId: string, items: Highlight[]): Promise<string | null> {
  if (items.length === 0 || items.length > MAX_HIGHLIGHTS) return "Nothing to save.";
  const { error } = await db.rpc("add_question_highlights", { p_question_id: questionId, p_items: items });
  return error ? FAILED : null;
}

export async function deleteHighlights(db: Db, questionId: string, ids: string[]): Promise<string | null> {
  if (ids.length === 0 || ids.length > MAX_HIGHLIGHTS) return "Nothing to remove.";
  const { error } = await db.rpc("remove_question_highlights", { p_question_id: questionId, p_ids: ids });
  return error ? "Could not remove the highlight. Try again." : null;
}

/** Sets, changes or (with a blank text) removes the note of a highlight that is already saved. */
export async function setHighlightNote(db: Db, questionId: string, id: string, note: string): Promise<string | null> {
  const text = cleanNote(note);
  if (text === null) return "That note cannot be saved.";
  const { error } = await db.rpc("set_question_highlight_note", { p_question_id: questionId, p_id: id, p_note: text });
  if (!error) return null;
  return error.code === "P0002" ? "That highlight is gone, so the note was not saved." : "Could not save the note. Try again.";
}
