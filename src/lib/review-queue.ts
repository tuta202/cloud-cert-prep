import { prepareQuestion } from "./question-validation";

/** Questions hidden from learners because the import found a problem, shown a page at a time. */
export const REVIEW_PAGE_SIZE = 25;

export type ReviewItem = {
  id: string;
  exam_code: string;
  number: number;
  source_id: string;
  question_text: string;
  options: string[];
  correct_answers: string[];
};

/** The link to a page of the queue, optionally for one exam. Page 1 and "all exams" are left out of the address. */
export function reviewHref(exam: string | null, page = 1): string {
  const q = new URLSearchParams();
  if (exam) q.set("exam", exam);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/admin/review?${s}` : "/admin/review";
}

/**
 * Where the editor may send the admin after saving. Only a page of the review queue is accepted (a path with a plain
 * query string), so a crafted form field cannot turn the redirect into one to another address.
 */
export function safeReviewReturn(raw: string | null | undefined): string | null {
  const v = String(raw ?? "");
  return /^\/admin\/review(\?[A-Za-z0-9=&_.-]{0,200})?$/.test(v) ? v : null;
}

/** What is wrong with a hidden question, in the import's own words ("only 1 option(s)", "no correct answer", ...). */
export function reviewProblems(item: Pick<ReviewItem, "question_text" | "options" | "correct_answers">): string[] {
  const q = prepareQuestion({ question_text: item.question_text, options: item.options, correct_answers: item.correct_answers });
  const problems = [...q.problems];
  if (q.question_text === "") problems.unshift("the question text is empty");
  return problems;
}
