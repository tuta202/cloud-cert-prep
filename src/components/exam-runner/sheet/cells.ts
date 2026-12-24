/** What one row of the sheet holds: column A, the wide column B, then C (the pick) and D (the verdict). */
export type Cell = {
  content?: React.ReactNode;
  /** What the formula bar shows when the cell is selected. */
  text?: string;
  className?: string;
  onClick?: () => void;
  /** Read out to screen readers for a clickable cell. */
  label?: string;
};
export type SheetRow = {
  key: string;
  a?: Cell;
  b?: Cell;
  c?: Cell;
  d?: Cell;
  /** An option that can be struck through (crossed out while working by elimination). */
  strike?: { on: boolean; toggle: () => void };
};

/** What React knows a row of the grid by: its place, not what it holds. Changing tab or question then rewrites the words and leaves
 *  the thousands of cells standing (making them again is a visible pause). The note's row keeps its own: it holds what is being typed. */
export const rowKey = (row: SheetRow, place: number) => (row.key === "note" ? "note" : place);

/** How many rows the grid has, the same on both tabs: enough to run off a window, and room under the longest list. */
export const gridSize = (questions: number) => Math.max(60, questions + 13);

/** Markdown marks taken off, for the one-line formula bar. */
export const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
