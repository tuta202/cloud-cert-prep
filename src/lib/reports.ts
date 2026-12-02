/** What a learner can report about a question. The ids match the check constraint on `question_reports.category`. */
export const REPORT_CATEGORIES = [
  { id: "wrong_answer", label: "The correct answer is wrong", hint: "Another option is the right one.", needsSolution: true },
  { id: "wrong_explanation", label: "The explanation is wrong or unclear", hint: "The reasoning does not match the question.", needsSolution: true },
  { id: "wrong_question", label: "The question text is wrong", hint: "Missing, cut off or does not make sense.", needsSolution: false },
  { id: "wrong_option", label: "An answer option is wrong or misspelled", hint: "Mention which option in the details.", needsSolution: false },
  { id: "typo", label: "Typo or formatting problem", hint: "Wording, code blocks, tables.", needsSolution: false },
  { id: "image", label: "An image is missing or unreadable", hint: "", needsSolution: false },
  { id: "other", label: "Something else", hint: "Please describe it below.", needsSolution: false },
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["id"];

export const REPORT_MESSAGE_MAX = 1000;

export const reportLabel = (id: string) => REPORT_CATEGORIES.find((c) => c.id === id)?.label ?? id;

/** The problem with a report as typed, or null when it can be sent. Mirrors the checks in `report_question`. */
export function validateReport(category: ReportCategory | null, message: string): string | null {
  if (!category) return "Choose what is wrong.";
  const text = message.trim();
  if (text.length > REPORT_MESSAGE_MAX) return `Keep the details under ${REPORT_MESSAGE_MAX} characters.`;
  if (category === "other" && text === "") return "Please describe the problem.";
  return null;
}

/** A sentence for a failed `report_question` call. The database's own wording is never shown as is. */
export function reportError(error: { code?: string; message?: string }): string {
  if (error.code === "54000") return "You have sent a lot of reports today. Please try again tomorrow.";
  if (error.message?.includes("after the exam")) return "You can report the answer or the explanation after the exam is submitted.";
  if (error.code === "P0002") return "This question is no longer available.";
  return "Could not send the report. Please try again.";
}
