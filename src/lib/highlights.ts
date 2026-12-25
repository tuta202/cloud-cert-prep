/**
 * Highlights a learner makes in a question and its explanation: what they belong to and the limits. Finding the words again is in
 * highlight-text.ts. Pure logic only (no DOM, no storage), so it can be tested on its own.
 */
import { anchorAt, newestKept, parseAnchor, sameWords, type Anchor } from "@/lib/highlight-text";

export { cleanNote, countHighlights, findHighlight, joinPieces, removeHighlights, resolveOffset, snapToWords, withNote, MAX_NOTE, type HighlightCounts } from "@/lib/highlight-text";

export type Highlight = Anchor & { r: Region };
/** The block of text a highlight is in: the question (and its options' stem) or the explanation. Each is looked up in its own text. */
export type Region = "q" | "e";
export const REGIONS: readonly Region[] = ["q", "e"];
export const isRegion = (v: unknown): v is Region => v === "q" || v === "e";
const MAX_QUOTE = 1000;
export const MAX_HIGHLIGHTS = 50; // per question; the database holds the same limit

const inRegion = ({ id, ...rest }: Anchor, r: Region): Highlight => ({ id, r, ...rest });

/** One highlight as received from somewhere that cannot be trusted (a request, the browser's storage); null when it is not a well-formed one. */
export function parseHighlight(v: unknown): Highlight | null {
  const anchor = parseAnchor(v, MAX_QUOTE);
  const r = (v as { r?: unknown } | null)?.r;
  return anchor && isRegion(r) ? inRegion(anchor, r) : null;
}

/** The list the database holds for one question; anything unreadable is left out. */
export function parseHighlightList(items: unknown): Highlight[] {
  const seen = new Set<string>();
  return (Array.isArray(items) ? items : [])
    .map(parseHighlight)
    .filter((h): h is Highlight => !!h && !seen.has(h.id) && !!seen.add(h.id))
    .slice(0, MAX_HIGHLIGHTS);
}

/** A highlight for text[start, end) of a block; null when nothing is left or it is too long. */
export function makeHighlight(r: Region, text: string, start: number, end: number, now?: number): Highlight | null {
  const anchor = anchorAt(text, start, end, MAX_QUOTE, now);
  return anchor && inRegion(anchor, r);
}

/** At most MAX_HIGHLIGHTS, in their order: those with a note stay, and then the newest (the same rule the database follows). */
export const keepMost = (items: Highlight[]): Highlight[] => newestKept(items, MAX_HIGHLIGHTS);

/** The same passage of the same block. */
export const sameSpot = (a: Highlight, b: Highlight) => a.r === b.r && sameWords(a, b);

/** Adds a highlight unless the same passage is already highlighted; newest last, past the limit the oldest without a note goes. */
export function addHighlight(items: Highlight[], h: Highlight): Highlight[] {
  if (items.some((x) => sameSpot(x, h))) return items;
  return keepMost([...items, h]);
}

