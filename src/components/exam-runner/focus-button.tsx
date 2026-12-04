"use client";

import { cn } from "@/lib/cn";
import { toggleFocusMode, useFocusMode } from "@/lib/use-focus-mode";

const corners = (inward: boolean) => (inward ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5");

/**
 * Focus mode toggle in the exam header: the icon points outwards (go full window) or inwards (come back), and the
 * button is outlined while it is on. The text stays "Focus" (hidden on phones) so the row does not shift when it is pressed.
 */
export function FocusButton() {
  const on = useFocusMode();
  return (
    <button
      type="button"
      onClick={toggleFocusMode}
      aria-pressed={on}
      title={on ? "Exit focus mode (Esc)" : "Focus mode: hide the menu and top bar (Shift+F)"}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-lg border bg-surface px-2 text-label font-semibold transition-colors hover:bg-surface-2 hover:text-fg sm:px-2.5",
        on ? "border-brand text-fg" : "border-border text-fg-muted",
      )}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={corners(on)} />
      </svg>
      <span className="max-sm:sr-only">Focus</span>
    </button>
  );
}
