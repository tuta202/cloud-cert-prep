"use client";

import { useState } from "react";
import type { AnswerState } from "@/types/db";

export const GRID_PAGE_SIZE = 40;

type Props = {
  questionIds: string[];
  index: number;
  page: number;
  answers: Record<string, AnswerState>;
  bookmarks: Set<string>;
  noted: Set<string>;
  onPage: (page: number) => void;
  onGo: (index: number) => void;
};

export function QuestionGrid({ questionIds, index, page, answers, bookmarks, noted, onPage, onGo }: Props) {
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
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide">Questions</h2>
          <p className="text-xs text-slate-500">{start + 1} – {Math.min(start + GRID_PAGE_SIZE, total)} / {total}</p>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <button aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)} className="size-9 rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700">‹</button>
          <span className="w-12 text-center text-xs font-semibold">{page + 1}/{pages}</span>
          <button aria-label="Next page" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="size-9 rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700">›</button>
        </div>
      </div>

      <form onSubmit={submitJump} className="flex gap-2">
        <input
          value={jump} onChange={(e) => setJump(e.target.value)} inputMode="numeric"
          placeholder={`Go to (1–${total})`} aria-label="Go to question number"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <button className="rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">Go</button>
      </form>

      <div className="grid grid-cols-5 gap-2">
        {questionIds.slice(start, start + GRID_PAGE_SIZE).map((id, k) => {
          const i = start + k;
          const a = answers[id];
          const state = a?.isCorrect === true ? "correct" : a?.isCorrect === false ? "wrong" : a && a.selected.length > 0 ? "answered" : "none";
          const cls =
            i === index
              ? "border-blue-600 bg-blue-600 text-white"
              : state === "correct"
                ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : state === "answered"
                  ? "border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-200"
                : state === "wrong"
                  ? "border-red-400 bg-red-50 text-red-800 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300";
          return (
            <button
              key={id} onClick={() => onGo(i)}
              aria-label={`Question ${i + 1}${state !== "none" ? `, ${state}` : ""}${bookmarks.has(id) ? ", bookmarked" : ""}${noted.has(id) ? ", has note" : ""}`}
              aria-current={i === index ? "true" : undefined}
              className={`relative flex h-11 items-center justify-center rounded-lg border text-sm font-semibold ${cls} ${bookmarks.has(id) || a?.flagged ? "ring-2 ring-amber-400" : ""}`}
            >
              {i + 1}
              {noted.has(id) && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-sky-500" />}
            </button>
          );
        })}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
        <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-blue-600" />Current</li>
        <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-blue-200" />Answered</li>
        <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-emerald-400" />Correct</li>
        <li><span className="mr-1 inline-block size-2.5 rounded-sm bg-red-400" />Wrong</li>
        <li><span className="mr-1 inline-block size-2.5 rounded-sm ring-2 ring-amber-400" />Bookmarked / flagged</li>
        <li><span className="mr-1 inline-block size-2 rounded-full bg-sky-500" />Has note</li>
      </ul>
    </div>
  );
}
