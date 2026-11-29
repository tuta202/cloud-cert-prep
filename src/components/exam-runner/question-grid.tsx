"use client";

import { useState } from "react";
import type { AnswerState } from "@/types/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IconChevronLeft, IconChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export const GRID_PAGE_SIZE = 40;

type Props = {
  questionIds: string[];
  index: number;
  page: number;
  answers: Record<string, AnswerState>;
  bookmarks: Set<string>;
  /** Timed exam only: questions flagged to come back to. */
  flagged?: Set<string>;
  noted: Set<string>;
  onPage: (page: number) => void;
  onGo: (index: number) => void;
};

const LEGEND: { label: string; swatch: string }[] = [
  { label: "Current", swatch: "bg-brand" },
  { label: "Selected", swatch: "bg-brand-subtle border border-brand/40" },
  { label: "Correct", swatch: "bg-success-subtle border border-success" },
  { label: "Wrong", swatch: "bg-danger-subtle border border-danger" },
  { label: "Bookmarked", swatch: "ring-2 ring-warning" },
  { label: "Flagged", swatch: "rounded-full bg-danger" },
  { label: "Has note", swatch: "rounded-full bg-info" },
];

export function QuestionGrid({ questionIds, index, page, answers, bookmarks, flagged, noted, onPage, onGo }: Props) {
  const total = questionIds.length;
  const pages = Math.max(1, Math.ceil(total / GRID_PAGE_SIZE));
  const start = page * GRID_PAGE_SIZE;
  const [jump, setJump] = useState("");

  function submitJump(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(jump);
    if (Number.isInteger(n) && n >= 1 && n <= total) {
      onGo(n - 1);
      setJump("");
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-card font-semibold">Questions</h2>
          <p className="text-label text-fg-muted tabular-nums">
            {start + 1}–{Math.min(start + GRID_PAGE_SIZE, total)} of {total}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)} className="w-8 px-0">
            <IconChevronLeft className="size-4" />
          </Button>
          <span className="w-11 text-center text-label font-medium tabular-nums text-fg-muted">
            {page + 1}/{pages}
          </span>
          <Button variant="secondary" size="sm" aria-label="Next page" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="w-8 px-0">
            <IconChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <form onSubmit={submitJump} className="flex gap-2">
        <Input
          value={jump}
          onChange={(e) => setJump(e.target.value)}
          inputMode="numeric"
          placeholder={`Go to question (1–${total})`}
          aria-label="Go to question number"
          className="h-9 min-w-0 flex-1 text-meta"
        />
        <Button variant="secondary" size="sm" className="h-9">
          Go
        </Button>
      </form>

      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {questionIds.slice(start, start + GRID_PAGE_SIZE).map((id, k) => {
          const i = start + k;
          const a = answers[id];
          const state = a?.isCorrect === true ? "correct" : a?.isCorrect === false ? "wrong" : a && a.selected.length > 0 ? "answered" : "none";
          const tone =
            i === index
              ? "border-brand bg-brand text-on-brand"
              : state === "correct"
                ? "border-success bg-success-subtle text-success-fg"
                : state === "wrong"
                  ? "border-danger bg-danger-subtle text-danger-fg"
                  : state === "answered"
                    ? "border-brand/40 bg-brand-subtle text-brand-fg"
                    : "border-border bg-surface text-fg-muted hover:border-fg-subtle hover:bg-surface-2";
          const marked = bookmarks.has(id);
          const flag = flagged?.has(id) ?? false;
          return (
            <button
              key={id}
              onClick={() => onGo(i)}
              aria-label={`Question ${i + 1}${state !== "none" ? `, ${state}` : ""}${marked ? ", bookmarked" : ""}${flag ? ", flagged for review" : ""}${noted.has(id) ? ", has note" : ""}`}
              aria-current={i === index ? "true" : undefined}
              className={cn(
                "relative flex h-10 items-center justify-center rounded-lg border text-meta font-medium tabular-nums transition-colors duration-150",
                tone,
                marked && "ring-2 ring-warning ring-offset-1 ring-offset-surface",
              )}
            >
              {i + 1}
              {noted.has(id) && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-info" />}
              {flag && <span className="absolute left-1 top-1 size-1.5 rounded-full bg-danger" />}
            </button>
          );
        })}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border-subtle pt-3 text-label text-fg-muted">
        {LEGEND.filter((l) => l.label !== "Flagged" || flagged).map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <span className={cn("inline-block size-2.5 shrink-0 rounded-sm", l.swatch)} aria-hidden />
            {l.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
