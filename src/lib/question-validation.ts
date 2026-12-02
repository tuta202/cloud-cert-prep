import { parseGroupAnswer, parseGroups } from "./grouped";

/**
 * The rules a question must meet before learners are shown it. One copy, used by the import script
 * (scripts/lib/questions.ts) and by the admin's question editor, so the two cannot disagree.
 */

/** Non-breaking spaces become ordinary spaces, then the ends are trimmed. */
export const clean = (s: string) => s.replace(/ /g, " ").trim();

export type QuestionInput = { question_text: string; options: string[]; correct_answers: string[]; explanation?: string };
export type PreparedQuestion = {
  question_text: string;
  options: string[];
  correct_answers: string[];
  explanation: string;
  /** What is wrong with it. Empty means a learner can be shown the question. */
  problems: string[];
};

/**
 * Clean the text, normalise the answers and list the problems.
 * Ordinary questions answer with letters (A, B, ...); grouped ones (HOTSPOT / DRAG DROP) with "groupN:choice", one per row.
 */
export function prepareQuestion(input: QuestionInput): PreparedQuestion {
  const options = input.options.map(clean);
  const groups = parseGroups(options);
  const answers = [...new Set(input.correct_answers.map((a) => (groups ? clean(a) : a.trim().toUpperCase())))].sort();
  const problems: string[] = [];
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
  return { question_text: clean(input.question_text), options, correct_answers: answers, explanation: clean(input.explanation ?? ""), problems };
}

/** "A. First" -> "First". Used when options carry their own letter, so the editor can renumber them. */
export const LETTER_PREFIX = /^[A-Z]\.\s+/;
export const hasLetterPrefixes = (options: string[]) => options.length > 0 && options.every((o) => LETTER_PREFIX.test(o));
