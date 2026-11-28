"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { IconArrowRight } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export type ResultItem = { index: number; status: "correct" | "wrong" | "unanswered"; bookmarked: boolean };
type Filter = "all" | "wrong" | "unanswered" | "correct" | "bookmarked";
const ALL_FILTERS: Filter[] = ["all", "wrong", "unanswered", "correct", "bookmarked"];

/** `filters` lets a practice summary drop "bookmarked", which only exists for timed exams. */
export function ResultGrid({ attemptId, items, filters = ALL_FILTERS }: { attemptId: string; items: ResultItem[]; filters?: Filter[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = items.filter((i) => filter === "all" || (filter === "bookmarked" ? i.bookmarked : i.status === filter));
  const first = shown[0]?.index;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter questions" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn(
                "h-8 rounded-lg border px-3 text-meta font-medium capitalize transition-colors duration-150",
                filter === f ? "border-brand bg-brand-subtle text-brand-fg" : "border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {f}
            </button>
          ))}
        </div>
        {first !== undefined && (
          <Link href={`/attempts/${attemptId}?q=${first + 1}`} className={buttonClass({ size: "sm", className: "ml-auto" })}>
            Review {shown.length} question{shown.length === 1 ? "" : "s"}
            <IconArrowRight className="size-4" />
          </Link>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
        {shown.map((i) => (
          <Link
            key={i.index}
            href={`/attempts/${attemptId}?q=${i.index + 1}`}
            aria-label={`Question ${i.index + 1}, ${i.status}${i.bookmarked ? ", bookmarked" : ""}`}
            className={cn(
              "flex h-10 items-center justify-center rounded-lg border text-meta font-medium tabular-nums transition-colors duration-150",
              i.status === "correct"
                ? "border-success bg-success-subtle text-success-fg"
                : i.status === "wrong"
                  ? "border-danger bg-danger-subtle text-danger-fg"
                  : "border-border bg-surface text-fg-muted hover:bg-surface-2",
              i.bookmarked && "ring-2 ring-warning ring-offset-1 ring-offset-surface",
            )}
          >
            {i.index + 1}
          </Link>
        ))}
        {shown.length === 0 && <p className="col-span-full text-meta text-fg-muted">No questions match this filter.</p>}
      </div>
    </section>
  );
}
