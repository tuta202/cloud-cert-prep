/** The content of a question as `question_revisions` keeps it (before / after each admin edit). */
export type Snapshot = { question_text: string; options: string[]; correct_answers: string[]; explanation: string };

export type FieldChange = { field: keyof Snapshot; label: string; before: string; after: string };

const FIELDS: { field: keyof Snapshot; label: string; show: (s: Snapshot) => string }[] = [
  { field: "question_text", label: "Question", show: (s) => s.question_text },
  { field: "options", label: "Options", show: (s) => s.options.join("\n") },
  { field: "correct_answers", label: "Correct answer", show: (s) => s.correct_answers.join(", ") },
  { field: "explanation", label: "Explanation", show: (s) => s.explanation },
];

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** A stored snapshot, checked. Anything that is not the expected shape gives null instead of breaking the page. */
export function asSnapshot(v: unknown): Snapshot | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.question_text !== "string" || !isStrings(o.options) || !isStrings(o.correct_answers)) return null;
  return { question_text: o.question_text, options: o.options, correct_answers: o.correct_answers, explanation: typeof o.explanation === "string" ? o.explanation : "" };
}

/** What an edit changed, field by field (only the fields that differ). */
export function changedFields(before: Snapshot, after: Snapshot): FieldChange[] {
  return FIELDS.flatMap(({ field, label, show }) => {
    const b = show(before);
    const a = show(after);
    return b === a ? [] : [{ field, label, before: b, after: a }];
  });
}

export const sameContent = (a: Snapshot, b: Snapshot) => changedFields(a, b).length === 0;
