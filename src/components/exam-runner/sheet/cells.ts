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

/** Markdown marks taken off, for the one-line formula bar. */
export const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
