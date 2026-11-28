import { createHash } from "node:crypto";
import { z } from "zod";

export const SourceFile = z.object({
  exam: z.object({ code: z.string().min(1), title: z.string().min(1) }),
  questions: z.array(
    z.object({
      id: z.string().min(1),
      question_text: z.string(),
      options: z.array(z.string()),
      correct_answers: z.array(z.string()),
      explanation_fallback: z.string().optional().default(""),
    }),
  ),
});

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

const clean = (s: string) => s.replace(/\u00a0/g, " ").trim();

export function buildRows(src: z.infer<typeof SourceFile>) {
  const seen = new Set<string>();
  const issues: string[] = [];
  const rows: Row[] = src.questions.map((q, i) => {
    const number = i + 1;
    const options = q.options.map(clean);
    const answers = [...new Set(q.correct_answers.map((a) => a.trim().toUpperCase()))].sort();
    const problems: string[] = [];
    if (seen.has(q.id)) problems.push("duplicate id");
    seen.add(q.id);
    if (options.length < 2) problems.push(`only ${options.length} option(s)`);
    if (answers.length === 0) problems.push("no correct answer");
    if (answers.some((a) => a.length !== 1 || a.charCodeAt(0) - 65 >= options.length)) {
      problems.push(`answer ${answers.join(",")} outside ${options.length} options`);
    }
    if (problems.length) issues.push(`#${number} (${q.id}): ${problems.join("; ")}`);
    const question_text = clean(q.question_text);
    const explanation = clean(q.explanation_fallback);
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
