export const NOTES_PER_PAGE = 20;

/** One exam the person has notes in (a row of my_notes_summary). `note_count` arrives as a number or a string, depending on the driver. */
export type NotesExam = {
  exam_id: string;
  code: string;
  title: string;
  provider: string;
  logo_url: string | null;
  note_count: number | string;
  /** Terms: highlights that carry a note (my_terms_summary). */
  term_count: number | string;
  last_updated: string;
};

/** One term (a row of list_my_terms): words the learner highlighted in a question, with what they wrote about them. */
export type TermRow = {
  question_id: string;
  number: number;
  question_text: string;
  /** "q": in the question, "e": in its explanation. */
  region: string;
  quote: string;
  note: string;
  total: number | string;
};

type ExamHead = { exam_id: string; code: string; title: string; provider: string; logo_url: string | null; last_updated: string };

/** The exams of the two summaries as one list: an exam with notes, terms or both, most recently touched first. */
export function mergeSummaries(notes: (ExamHead & { note_count: number | string })[], terms: (ExamHead & { term_count: number | string })[]): NotesExam[] {
  const byExam = new Map<string, NotesExam>();
  for (const n of notes) byExam.set(n.exam_id, { ...n, term_count: 0 });
  for (const t of terms) {
    const have = byExam.get(t.exam_id);
    if (have) byExam.set(t.exam_id, { ...have, term_count: t.term_count, last_updated: t.last_updated > have.last_updated ? t.last_updated : have.last_updated });
    else byExam.set(t.exam_id, { ...t, note_count: 0 });
  }
  return [...byExam.values()].sort((a, b) => (a.last_updated < b.last_updated ? 1 : a.last_updated > b.last_updated ? -1 : a.code.localeCompare(b.code)));
}

export type NotesTab = "notes" | "terms";
export const parseTab = (v: string | undefined): NotesTab => (v === "terms" ? "terms" : "notes");

/** One note (a row of list_my_notes). `total` is the number of notes of the exam, the same on every row. */
export type NoteRow = {
  question_id: string;
  number: number;
  question_text: string;
  content: string;
  updated_at: string;
  total: number | string;
};

export const notesLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "note" : "notes"}`;
export const termsLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "term" : "terms"}`;

/** The question as one plain line: Markdown images and markers removed, whitespace collapsed (for a two-line preview). */
export const plainText = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();

/** Address of one page of an exam's notes. Page 1 has no `?page=` so there is one address for it. */
export const examNotesHref = (code: string, page = 1, tab: NotesTab = "notes") => {
  const query = [tab === "terms" ? "tab=terms" : "", page > 1 ? `page=${page}` : ""].filter(Boolean).join("&");
  return `/notes/${encodeURIComponent(code)}${query ? `?${query}` : ""}`;
};
