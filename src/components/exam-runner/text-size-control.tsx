"use client";

import { cn } from "@/lib/cn";

/** A− / A+ for the reading size of the question, options and explanation. */
export function TextSizeControl({
  scale, canSmaller, canLarger, onSmaller, onLarger, className,
}: { scale: number; canSmaller: boolean; canLarger: boolean; onSmaller: () => void; onLarger: () => void; className?: string }) {
  const btn =
    "flex h-full w-8 items-center justify-center font-semibold text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-35";
  return (
    <div role="group" aria-label="Text size" className={cn("flex h-8 items-stretch overflow-hidden rounded-lg border border-border bg-surface", className)}>
      <button type="button" onClick={onSmaller} disabled={!canSmaller} aria-label="Smaller text" className={cn(btn, "text-label")}>
        A<span aria-hidden>−</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{`Text size ${Math.round(scale * 100)} percent`}</span>
      <button type="button" onClick={onLarger} disabled={!canLarger} aria-label="Larger text" className={cn(btn, "text-body")}>
        A<span aria-hidden>+</span>
      </button>
    </div>
  );
}
