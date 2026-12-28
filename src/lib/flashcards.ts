/** Flashcards: reading decks exported by Anki or Quizlet, and writing text they can import. */

import { parseGroups, valueOfRow } from "@/lib/grouped";
import { letter } from "@/types/db";

export type Card = { front: string; back: string };

export const LIMITS = { cards: 2000, front: 4000, back: 8000, name: 100 };

// ---- import ----

export type Separator = "auto" | "tab" | "comma" | "semicolon";
export type Parsed = { cards: Card[]; skipped: number };

const NAMED: Record<string, string> = { tab: "\t", comma: ",", semicolon: ";", pipe: "|", space: " ", colon: ":" };

/** Records split at `sep` and line ends; a field in quotes (CSV style, "" for a quote) may hold both. */
function records(text: string, sep: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const ends = (at: number) => at >= text.length || text[at] === "\n" || text.startsWith(sep, at);
  while (i <= text.length) {
    let field: string | null = null;
    if (text[i] === '"') {
      // quoted only if the closing quote ends the field: `"Shared" model` is ordinary text
      let j = i + 1;
      let value = "";
      while (j < text.length) {
        if (text[j] !== '"') value += text[j++];
        else if (text[j + 1] === '"') {
          value += '"';
          j += 2;
        } else break;
      }
      if (text[j] === '"' && ends(j + 1)) {
        field = value;
        i = j + 1;
      }
    }
    if (field === null) {
      let j = i;
      while (!ends(j)) j++;
      field = text.slice(i, j);
      i = j;
    }
    row.push(field);
    if (text.startsWith(sep, i) && i < text.length) i += sep.length;
    else {
      out.push(row);
      row = [];
      i += 1; // past the line end, or past the end of the text
    }
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Anki's HTML fields as plain text with line breaks. */
function fromHtml(html: string): string {
  return html
    .replace(/\[sound:[^\]]*\]/g, "")
    .replace(/<br\s*\/?>|<\/(div|p|li|tr|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<img[^>]*>/gi, "[image]")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, name: string) => {
      if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? all;
      const code = Number(name[1] === "x" || name[1] === "X" ? `0${name.slice(1)}` : name.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    });
}

const tidy = (s: string) => s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/**
 * Cards from pasted or uploaded text. Two shapes are read:
 *  - an Anki "Notes in plain text" export: `#separator:`, `#html:` and `#… column:` lines, then one note per record;
 *  - what Quizlet's Export gives (or typed by hand): one card a line, term and definition split at the first separator.
 *    A line with no separator goes on with the card above.
 * `skipped` counts entries that did not make a card (a side missing or too long, or past the limit of cards).
 */
export function parseCards(input: string, separator: Separator = "auto"): Parsed {
  const lines = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const headers: Record<string, string> = {};
  let start = 0;
  while (start < lines.length) {
    const header = /^#([a-z ]+):(.*)$/i.exec(lines[start]);
    if (!header) break;
    headers[header[1].toLowerCase()] = header[2];
    start++;
  }
  const anki = start > 0;
  const body = lines.slice(start).join("\n");
  const declared = headers.separator === undefined ? undefined : (NAMED[headers.separator.trim().toLowerCase()] ?? headers.separator);
  const sep = separator !== "auto" ? NAMED[separator] : declared || (anki || body.includes("\t") ? "\t" : body.includes(";") ? ";" : ",");
  const html = headers.html?.trim() === "true";
  // columns of an Anki file that are not the card itself
  const extra = new Set(["guid column", "notetype column", "deck column", "tags column"].map((k) => Number(headers[k]) - 1).filter((n) => n >= 0));

  const drafts: Card[] = [];
  let skipped = 0;
  for (const row of records(body, sep)) {
    const fields = row.filter((_, i) => !extra.has(i));
    if (fields.every((f) => !f.trim())) {
      const last = drafts[drafts.length - 1];
      if (!anki && last?.back) last.back += "\n"; // a blank line inside a definition
      continue;
    }
    if (fields.length === 1) {
      const last = drafts[drafts.length - 1];
      if (!anki && last) last.back += `\n${fields[0]}`;
      else skipped++;
      continue;
    }
    const [front, ...rest] = html ? fields.map(fromHtml) : fields;
    // a file has one field a side (more are extra lines); typed text may use the separator inside the definition
    drafts.push({ front, back: anki ? rest.filter((f) => f.trim()).join("\n") : rest.join(sep === "\t" ? " " : sep) });
  }

  const cards: Card[] = [];
  for (const draft of drafts) {
    const card = { front: tidy(draft.front), back: tidy(draft.back) };
    if (!card.front || !card.back || card.front.length > LIMITS.front || card.back.length > LIMITS.back || cards.length >= LIMITS.cards) skipped++;
    else cards.push(card);
  }
  return { cards, skipped };
}

// ---- cards from exam questions ----

export type StudyRow = { id: string; number: number; question_text: string; options: string[]; correct_answers: string[]; explanation: string };

export type QuestionCard = {
  number: number;
  question: string;
  choices: { label: string; text: string; right: boolean }[];
  explanation: string;
};

/** Some banks store "A. text", some just "text": the letter is taken off where it is the option's own. */
const optionText = (option: string, i: number) => option.replace(new RegExp(`^\\s*${letter(i)}[.)]\\s+`), "");

/** A question as a card: its choices with the right ones marked. A grouped question has one choice line for each row. */
export function questionCard(row: StudyRow): QuestionCard {
  const groups = parseGroups(row.options);
  const choices = groups
    ? groups.map((g) => ({
        label: g.id,
        text: `${/^blank\d*$/i.test(g.prompt) || !g.prompt ? `Row ${g.id}` : g.prompt} (${g.choices.join(" / ")})`,
        right: false,
        answer: valueOfRow(row.correct_answers, g.id) ?? "",
      }))
    : row.options.map((o, i) => ({ label: letter(i), text: optionText(o, i), right: row.correct_answers.includes(letter(i)), answer: "" }));
  return {
    number: row.number,
    question: row.question_text,
    choices: choices.map((c) => ({ label: c.label, text: groups ? `${c.text}\n\n**→ ${c.answer}**` : c.text, right: c.right })),
    explanation: row.explanation,
  };
}

/** The two sides of a question as text, for an export file. */
export function exportCard(row: StudyRow): Card {
  const card = questionCard(row);
  const grouped = parseGroups(row.options) !== null;
  const shown = (text: string) => (grouped ? text.split("\n\n**→ ")[0] : text);
  const front = [card.question, card.choices.map((c) => `${c.label}. ${shown(c.text)}`).join("\n")].filter(Boolean).join("\n\n");
  const answers = grouped
    ? card.choices.map((c) => `${c.label}: ${valueOfRow(row.correct_answers, c.label) ?? ""}`)
    : card.choices.filter((c) => c.right).map((c) => `${c.label}. ${c.text}`);
  return { front, back: [answers.join("\n"), card.explanation].filter(Boolean).join("\n\n") };
}

// ---- export ----

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The little Markdown questions use, as the HTML Anki shows. */
function markdownHtml(text: string): string {
  return escapeHtml(text)
    .replace(/^```.*$\n?/gm, "")
    .replace(/!\[[^\]]*\]\((https?:[^)\s]+)\)/g, '<img src="$1">')
    .replace(/\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>");
}

/** A text file for Anki's File → Import. `markdown`: the sides are exam questions, not plain text a person typed. */
export function toAnki(cards: Card[], deck: string, markdown: boolean): string {
  const field = (s: string) => `"${(markdown ? markdownHtml(s) : escapeHtml(s)).replace(/\t/g, " ").replace(/\n/g, "<br>").replace(/"/g, '""')}"`;
  const head = ["#separator:tab", "#html:true", `#deck:${deck.replace(/\s+/g, " ").trim()}`];
  return `${[...head, ...cards.map((c) => `${field(c.front)}\t${field(c.back)}`)].join("\n")}\n`;
}

/** Text to paste into Quizlet's Import: a tab between term and definition, one card a line. Pictures become their address. */
export function toQuizlet(cards: Card[], markdown: boolean): string {
  const line = (s: string) => {
    const plain = markdown
      ? s.replace(/^```.*$\n?/gm, "").replace(/!\[[^\]]*\]\(([^)\s]+)\)/g, "$1").replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/\*\*|`/g, "")
      : s;
    return plain.split("\n").map((l) => l.trim()).filter(Boolean).join(" / ").replace(/\t/g, " ");
  };
  return `${cards.map((c) => `${line(c.front)}\t${line(c.back)}`).join("\n")}\n`;
}

/** A file name from a deck's name. */
export const fileName = (name: string, kind: "anki" | "quizlet") => `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "cards"}-${kind}.txt`;
