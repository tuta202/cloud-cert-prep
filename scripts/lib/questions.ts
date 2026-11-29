import { createHash } from "node:crypto";
import { z } from "zod";
import { parseGroupAnswer, parseGroups } from "../../src/lib/grouped";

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

const clean = (s: string) => s.replace(/\u00a0/g, " ").trim();

export function buildRows(src: z.infer<typeof SourceFile>) {
  const seen = new Set<string>();
  const issues: string[] = [];
  // Keep the exam's own order; the stored number is the position in that order (1, 2, 3, ...).
  const ordered = [...src].sort((a, b) => (a.question_number ?? 0) - (b.question_number ?? 0));
  const rows: Row[] = ordered.map((q, i) => {
    const number = i + 1;
    const options = q.options.map(clean);
    const groups = parseGroups(options);
    // Ordinary questions answer with letters (A, B, ...); grouped ones with "groupN:choice", one per row.
    const answers = [...new Set(q.correct_answers.map((a) => (groups ? clean(a) : a.trim().toUpperCase())))].sort();
    const problems: string[] = [];
    if (seen.has(q.id)) problems.push("duplicate id");
    seen.add(q.id);
    if (groups) {
      const picked = answers.map(parseGroupAnswer);
      if (answers.length === 0) problems.push("no correct answer");
      else if (picked.some((a) => a === null)) problems.push("malformed grouped answer");
      else {
        const byId = new Map(picked.map((a) => [a!.id, a!.value]));
        if (byId.size !== groups.length || groups.some((g) => !byId.has(g.id))) problems.push("grouped answer does not cover every row");
        else if (groups.some((g) => !g.choices.includes(byId.get(g.id)!))) problems.push("grouped answer is not one of the choices");
      }
    } else {
      if (options.length < 2) problems.push(`only ${options.length} option(s)`);
      if (answers.length === 0) problems.push("no correct answer");
      if (answers.some((a) => a.length !== 1 || a.charCodeAt(0) - 65 >= options.length)) {
        problems.push(`answer ${answers.join(",")} outside ${options.length} options`);
      }
    }
    if (problems.length) issues.push(`#${number} (${q.id}): ${problems.join("; ")}`);
    const question_text = clean(q.question_text);
    const explanation = clean(q.explanation);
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
