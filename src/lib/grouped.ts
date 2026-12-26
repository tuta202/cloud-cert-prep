/**
 * "Grouped" questions are the HOTSPOT / DRAG DROP style: several rows, and each row has its own set of choices
 * (Yes/No for a statement, a term for a blank, a principle for a task, ...). They are stored in the same columns as
 * ordinary questions:
 *   options          ["group1:<prompt> | choice, choice, choice", "group2:<prompt> | ...", ...]
 *   correct_answers  ["group1:<choice>", "group2:<choice>", ...]   (one per row)
 * so grading is the same "does the sorted pick equal the sorted answer" comparison as for A/B/C questions.
 */
export type GroupRow = { id: string; prompt: string; choices: string[] };

const ROW = /^group(\d+):([\s\S]*?)\s*\|\s*([\s\S]*)$/;
const ANSWER = /^group(\d+):([\s\S]*)$/;

export function parseGroupRow(option: string): GroupRow | null {
  const m = ROW.exec(option);
  if (!m) return null;
  const choices = m[3].split(/,\s*/).map((c) => c.trim()).filter(Boolean);
  return choices.length > 0 ? { id: m[1], prompt: m[2].trim(), choices } : null;
}

/** All options are rows; an empty list is not grouped. */
export function parseGroups(options: string[]): GroupRow[] | null {
  if (options.length === 0) return null;
  const rows = options.map(parseGroupRow);
  return rows.every((r): r is GroupRow => r !== null) ? (rows as GroupRow[]) : null;
}

export const isGrouped = (options: string[]) => parseGroups(options) !== null;

export const groupAnswer = (rowId: string, choice: string) => `group${rowId}:${choice}`;

export function parseGroupAnswer(answer: string): { id: string; value: string } | null {
  const m = ANSWER.exec(answer);
  return m ? { id: m[1], value: m[2].trim() } : null;
}

export const valueOfRow = (answers: string[], rowId: string) =>
  answers.map(parseGroupAnswer).find((a) => a?.id === rowId)?.value;

/** The picks after choosing `choice` in a row: one per row, and choosing the picked one takes it back. */
export function toggleRowPick(answers: string[], rowId: string, choice: string): string[] {
  const others = answers.filter((a) => !a.startsWith(`group${rowId}:`));
  return valueOfRow(answers, rowId) === choice ? others : [...others, groupAnswer(rowId, choice)];
}

/** "group1:No, group2:Yes" -> "1: No · 2: Yes" for messages. */
export const describeAnswers = (answers: string[]) =>
  answers.map(parseGroupAnswer).filter((a) => a !== null).sort((a, b) => Number(a.id) - Number(b.id)).map((a) => `${a.id}: ${a.value}`).join(" · ");
