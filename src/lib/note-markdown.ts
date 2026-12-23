/**
 * The little of Markdown a note understands: `code`, **bold**, *italic*, links, headings, lists, tables, quotes, rules, images and
 * fenced code. No HTML. Everything else stays as typed.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "image"; src: string; alt: string }
  | { type: "strong" | "em"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] };

export type Align = "left" | "center" | "right" | null;
export type Block =
  | { type: "p"; lines: Inline[][] }
  | { type: "heading"; text: Inline[] }
  | { type: "list"; ordered: boolean; start: number; items: Inline[][] }
  | { type: "table"; align: Align[]; head: Inline[][]; rows: Inline[][][] }
  | { type: "quote"; lines: Inline[][] }
  | { type: "rule" }
  | { type: "code"; text: string };

// An address may hold one level of brackets, as Wikipedia's do.
const URL_PART = String.raw`https?:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+`;
// In order: ![description](address), `code`, [text](address), **bold**, *italic*, _italic_ (not inside a word: snake_case stays), a bare address.
const INLINE = new RegExp(
  [
    String.raw`!\[([^\]\n]*)\]\((${URL_PART})\)`,
    "`([^`\\n]+)`",
    String.raw`\[([^\]\n]+)\]\((${URL_PART})\)`,
    String.raw`\*\*(?!\s)([^\n]+?)(?<!\s)\*\*`,
    String.raw`(?<![\w*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\w*])`,
    String.raw`(?<!\w)_(?![\s_])([^_\n]+?)(?<![\s_])_(?!\w)`,
    `(${URL_PART})`,
  ].join("|"),
  "g",
);

function parseInline(line: string, links = true): Inline[] {
  const out: Inline[] = [];
  const text = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last?.type === "text") last.text += s;
    else out.push({ type: "text", text: s });
  };
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    text(line.slice(at, m.index));
    at = m.index + m[0].length;
    const [all, alt, src, code, label, href, strong, star, under, bare] = m;
    if (src !== undefined) {
      if (links) out.push({ type: "image", src, alt });
      else text(alt);
    } else if (code !== undefined) out.push({ type: "code", text: code });
    else if (label !== undefined) {
      if (links) out.push({ type: "link", href, children: parseInline(label, false) });
      else text(all);
    } else if (strong !== undefined) out.push({ type: "strong", children: parseInline(strong, links) });
    else if (star !== undefined || under !== undefined) out.push({ type: "em", children: parseInline(star ?? under, links) });
    else if (links) {
      // The full stop or comma that ends the sentence is not part of the address.
      const url = bare.replace(/[.,;:!?'"]+$/, "");
      out.push({ type: "link", href: url, children: [{ type: "text", text: url }] });
      text(bare.slice(url.length));
    } else text(all);
  }
  text(line.slice(at));
  return out;
}

/** The cells of one table line. A `|` inside `code` or written as `\|` belongs to the cell; the outer pipes are not cells. */
function tableCells(line: string): string[] {
  const cells: string[] = [""];
  const trimmed = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  for (const m of trimmed.matchAll(/\\\||`[^`]*`|\||[^|`\\]+|[`\\]/g)) {
    if (m[0] === "|") cells.push("");
    else cells[cells.length - 1] += m[0] === "\\|" ? "|" : m[0];
  }
  return cells.map((c) => c.trim());
}

/** `| :--- | ---: |` under the first line is what makes the lines around it a table. */
function alignments(line: string | undefined): Align[] | null {
  if (!line?.includes("|")) return null;
  const cells = tableCells(line);
  if (!cells.every((c) => /^:?-+:?$/.test(c))) return null;
  return cells.map((c) => (c.endsWith(":") ? (c.startsWith(":") ? "center" : "right") : c.startsWith(":") ? "left" : null));
}

export function parseNote(note: string): Block[] {
  const lines = note.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  // the paragraph or list that the next line may continue; a blank line ends it
  let open: Block | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      blocks.push({ type: "code", text: code.join("\n") });
      open = null;
      continue;
    }
    if (!line.trim()) {
      open = null;
      continue;
    }
    const align = line.includes("|") ? alignments(lines[i + 1]) : null;
    if (align && tableCells(line).length === align.length) {
      const row = (l: string) => {
        const cells = tableCells(l);
        return align.map((_, c) => parseInline(cells[c] ?? "")); // as many as the heading has
      };
      const table: Block = { type: "table", align, head: row(line), rows: [] };
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes("|"); i++) table.rows.push(row(lines[i]));
      i--;
      blocks.push(table);
      open = null;
      continue;
    }
    if (/^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line)) {
      blocks.push({ type: "rule" });
      open = null;
      continue;
    }
    const quote = /^ {0,3}>\s?(.*)$/.exec(line);
    if (quote) {
      if (open?.type !== "quote") {
        open = { type: "quote", lines: [] };
        blocks.push(open);
      }
      open.lines.push(parseInline(quote[1]));
      continue;
    }
    // Every level looks the same: the box is small. `#tag` without a space stays text.
    const heading = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    if (heading?.[1]) {
      blocks.push({ type: "heading", text: parseInline(heading[1]) });
      open = null;
      continue;
    }
    const item = /^\s*(?:[-*]|(\d{1,3})\.)\s+(.*)$/.exec(line);
    if (item) {
      const ordered = item[1] !== undefined;
      if (open?.type !== "list" || open.ordered !== ordered) {
        open = { type: "list", ordered, start: ordered ? Number(item[1]) : 1, items: [] };
        blocks.push(open);
      }
      open.items.push(parseInline(item[2]));
      continue;
    }
    if (open?.type !== "p") {
      open = { type: "p", lines: [] };
      blocks.push(open);
    }
    open.lines.push(parseInline(line));
  }
  return blocks;
}

const inlineText = (parts: Inline[]): string => parts.map((p) => (p.type === "text" || p.type === "code" ? p.text : p.type === "image" ? p.alt : inlineText(p.children))).join("");

/** The note without its marks, for a preview of a line or two. */
export function noteToPlainText(note: string): string {
  return parseNote(note)
    .map((b) => {
      if (b.type === "code") return b.text;
      if (b.type === "heading") return inlineText(b.text);
      if (b.type === "p" || b.type === "quote") return b.lines.map(inlineText).join("\n");
      if (b.type === "table") return [b.head, ...b.rows].map((r) => r.map(inlineText).join(" · ")).join("\n");
      if (b.type === "rule") return "";
      return b.items.map((item, i) => `${b.ordered ? `${b.start + i}.` : "•"} ${inlineText(item)}`).join("\n");
    })
    .filter(Boolean)
    .join("\n");
}
