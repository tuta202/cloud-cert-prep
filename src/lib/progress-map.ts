/** The 3D progress map: one block per question. What a block says, and where it stands. */
export const STATES = ["correct", "wrong", "answered", "new"] as const;
export type BlockState = (typeof STATES)[number];

export const STATE_LABELS: Record<BlockState, string> = {
  correct: "Right last time",
  wrong: "Wrong last time",
  answered: "Answered, result not kept",
  new: "Not answered yet",
};

/** Wrong answers stand tallest, so that weak stretches of an exam are seen from any angle. */
export const HEIGHTS: Record<BlockState, number> = { correct: 0.9, wrong: 2.3, answered: 0.9, new: 0.2 };

/** The map's own status colours, checked for colour-blind readers in both themes (a plain green and red are not told apart). */
export const COLORS = { correct: "#0d9488", wrong: "#dc2626", answered: "#6366f1" } as const;

/** `progress` is the person's row for the question (absent: never answered); `last_correct` null: answered before results were kept. */
export function blockState(progress: { last_correct: boolean | null } | undefined): BlockState {
  if (!progress) return "new";
  return progress.last_correct === null ? "answered" : progress.last_correct ? "correct" : "wrong";
}

export function countStates(states: BlockState[]): Record<BlockState, number> {
  const counts = { correct: 0, wrong: 0, answered: 0, new: 0 };
  for (const s of states) counts[s] += 1;
  return counts;
}

/** The 3D floor is split into islands of 100 questions, 10 by 10. */
export const ISLAND = 100;
const SIDE = 10;
export const ISLAND_GAP = 2.4;
/** Room in front of an island for its label. */
export const LABEL_DEPTH = 2.4;

export type Island = {
  first: number; // places in the list of blocks, both included
  last: number;
  x: number; // middle of its blocks
  z: number;
  depth: number; // of its block area
  front: number; // the near edge, label included
};
export type Layout = { islands: Island[]; blocks: { x: number; z: number }[]; width: number; depth: number };

const islandCount = (count: number) => Math.max(1, Math.ceil(count / ISLAND));
const islandDepth = (count: number) => (count > ISLAND ? SIDE : Math.max(1, Math.ceil(count / SIDE)));
const span = (pieces: number, size: number) => pieces * size + (pieces - 1) * ISLAND_GAP;

/** How many islands stand side by side, so that they are drawn as large as the shape of the window allows. */
export function islandsPerRow(count: number, aspect: number, tilt = 0.75): number {
  const n = islandCount(count);
  let best = 1;
  let off = Infinity;
  for (let k = 1; k <= n; k++) {
    const rows = Math.ceil(n / k);
    const room = Math.max(span(k, SIDE) / aspect, span(rows, islandDepth(count) + LABEL_DEPTH) * tilt); // the smaller, the larger the islands
    const miss = Math.log(room) + (0.3 * (rows * k - n)) / k; // a last row with a lone island looks left over
    if (miss < off) [best, off] = [k, miss];
  }
  return best;
}

/**
 * Where everything stands, centred on the origin. Question 1 is front left (nearest to the eye, +z): numbers go to the right,
 * then away, inside an island and from one island to the next.
 */
export function islandLayout(count: number, perRow: number): Layout {
  const n = islandCount(count);
  const columns = Math.min(perRow, n);
  const deep = islandDepth(count);
  const width = span(columns, SIDE);
  const depth = span(Math.ceil(n / columns), deep + LABEL_DEPTH);
  const islands: Island[] = [];
  const blocks: { x: number; z: number }[] = [];
  for (let k = 0; k < n; k++) {
    const left = -width / 2 + (k % columns) * (SIDE + ISLAND_GAP);
    const front = depth / 2 - Math.floor(k / columns) * (deep + LABEL_DEPTH + ISLAND_GAP);
    const first = k * ISLAND;
    const last = Math.min(count, first + ISLAND) - 1;
    for (let j = 0; j <= last - first; j++) blocks.push({ x: left + (j % SIDE) + 0.5, z: front - LABEL_DEPTH - Math.floor(j / SIDE) - 0.5 });
    islands.push({ first, last, x: left + SIDE / 2, z: front - LABEL_DEPTH - deep / 2, depth: deep, front });
  }
  return { islands, blocks, width, depth };
}

/** The run of blocks of the island that holds place `i`. */
export function islandRange(i: number, count: number): { start: number; end: number } {
  const start = Math.floor(i / ISLAND) * ISLAND;
  return { start, end: Math.min(start + ISLAND, count) - 1 };
}

/**
 * The start of a question as one line of plain text. Takes off only the marks that are never part of the words, so that
 * `aws_s3_bucket`, `s3:*`, "> 5 ms" and "# of items" stay as written.
 */
export function previewText(markdown: string, limit = 600): string {
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^ {0,3}(#{1,6}|>) +/gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}

/** What an island says about itself. */
export function islandSummary(states: BlockState[], first: number, last: number): string {
  const counts = countStates(states.slice(first, last + 1));
  const checked = counts.correct + counts.wrong;
  if (checked > 0) return `${Math.round((counts.correct / checked) * 100)}% right`;
  return counts.answered > 0 ? "answered" : "not started";
}

/** Every question of the run was right the last time: its island gets a gold floor and a flag. */
export function allRight(states: BlockState[], first: number, last: number): boolean {
  return last >= first && states.slice(first, last + 1).every((s) => s === "correct");
}

/** A WebGL renderer that is the processor pretending to be a graphics card: far too slow for a thousand blocks. */
export const isSoftwareRenderer = (name: string) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

export type Stretch = { start: number; end: number; wrong: number }; // places in the list of blocks, both included

/** The runs of `size` questions with the most wrong answers, worst first; a run with none is not listed. */
export function weakStretches(states: BlockState[], size = ISLAND, take = 3): Stretch[] {
  const runs: Stretch[] = [];
  for (let start = 0; start < states.length; start += size) {
    const end = Math.min(start + size, states.length) - 1;
    const wrong = states.slice(start, end + 1).filter((s) => s === "wrong").length;
    if (wrong > 0) runs.push({ start, end, wrong });
  }
  return runs.sort((a, b) => b.wrong - a.wrong || a.start - b.start).slice(0, take);
}

/** The next block in this state after `from`, going round to the beginning; null when there is none. */
export function nextInState(states: BlockState[], from: number, state: BlockState): number | null {
  for (let step = 1; step <= states.length; step++) {
    const i = (from + step) % states.length;
    if (states[i] === state) return i;
  }
  return null;
}
