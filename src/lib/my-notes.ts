/**
 * My notes by exam: shared types and the small pure helpers of /notes and /notes/[code].
 * The data comes from the functions my_notes_summary and list_my_notes (20261206000100_notes_by_exam.sql).
 */

/** Notes shown on one page of /notes/[code]. */
export const NOTES_PER_PAGE = 20;

/** One exam the person has notes in (a row of my_notes_summary). `note_count` arrives as a number or a string, depending on the driver. */
export type NotesExam = {
  exam_id: string;
  code: string;
  title: string;
  provider: string;
  logo_url: string | null;
  note_count: number | string;
  last_updated: string;
};

/** One note (a row of list_my_notes). `total` is the number of notes of the exam, the same on every row. */
export type NoteRow = {
  question_id: string;
  number: number;
  question_text: string;
  content: string;
  updated_at: string;
  total: number | string;
};

/** "1 note", "12 notes". */
export const notesLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "note" : "notes"}`;

/** The question as one plain line: Markdown images and markers removed, whitespace collapsed (for a two-line preview). */
export const plainText = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();

/** Address of one page of an exam's notes. Page 1 has no `?page=` so there is one address for it. */
export const examNotesHref = (code: string, page = 1) => `/notes/${encodeURIComponent(code)}${page > 1 ? `?page=${page}` : ""}`;
