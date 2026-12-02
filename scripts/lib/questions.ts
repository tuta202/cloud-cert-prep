import { createHash } from "node:crypto";
import { z } from "zod";
import { prepareQuestion } from "../../src/lib/question-validation";

/** One question bank file = a plain array of these (extra fields such as topic, exam_id are ignored). */
export const SourceFile = z.array(
  z.object({
    id: z.string().min(1),
    question_number: z.number().optional(),
    question_text: z.string(),
    options: z.array(z.string()),
    correct_answers: z.array(z.string()),
    explanation: z.string().optional().default(""),
  }),
);

export type Row = {
  source_id: string;
  number: number;
  question_text: string;
  options: string[];
  correct_answers: string[];
  explanation: string;
  content_hash: string;
  needs_review: boolean;
  is_active: true;
};

export function buildRows(src: z.infer<typeof SourceFile>) {
  const seen = new Set<string>();
  const issues: string[] = [];
  // Keep the exam's own order; the stored number is the position in that order (1, 2, 3, ...).
  const ordered = [...src].sort((a, b) => (a.question_number ?? 0) - (b.question_number ?? 0));
  const rows: Row[] = ordered.map((q, i) => {
    const number = i + 1;
    // The rules for a question (cleaning, answer format, what makes it invalid) are shared with the admin's editor.
    const { question_text, options, correct_answers: answers, explanation, problems } = prepareQuestion(q);
    if (seen.has(q.id)) problems.push("duplicate id");
    seen.add(q.id);
    if (problems.length) issues.push(`#${number} (${q.id}): ${problems.join("; ")}`);
    const content_hash = createHash("sha256")
      .update(JSON.stringify([question_text, options, answers, explanation, number]))
      .digest("hex");
    return {
      source_id: q.id, number, question_text, options, correct_answers: answers,
      explanation, content_hash, needs_review: problems.length > 0, is_active: true,
    };
  });
  return { rows, issues };
}
