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
export const HEIGHTS: Record<BlockState, number> = { correct: 0.9, wrong: 2.3, answered: 0.9, new: 0.28 };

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

/** Blocks in one row: at most `widest` (40; a narrow screen takes fewer), a wider-than-deep floor for a small exam. */
export const columnsFor = (count: number, widest = 40) => Math.max(1, Math.min(widest, Math.ceil(Math.sqrt(count * 1.6))));

/** Where block `i` stands, centred on the origin. Rows are read as a page is: left to right, the first row farthest away. */
export function blockPosition(i: number, count: number, columns = columnsFor(count)): { x: number; z: number } {
  const rows = Math.ceil(count / columns);
  return { x: (i % columns) - (columns - 1) / 2, z: Math.floor(i / columns) - (rows - 1) / 2 };
}

/** A WebGL renderer that is the processor pretending to be a graphics card: far too slow for a thousand blocks. */
export const isSoftwareRenderer = (name: string) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

export type Stretch = { start: number; end: number; wrong: number }; // places in the list of blocks, both included

/** The runs of `size` questions with the most wrong answers, worst first; a run with none is not listed. */
export function weakStretches(states: BlockState[], size = 50, take = 3): Stretch[] {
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
