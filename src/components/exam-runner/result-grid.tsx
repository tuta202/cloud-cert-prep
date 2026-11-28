"use client";

import Link from "next/link";
import { useState } from "react";

export type ResultItem = { index: number; status: "correct" | "wrong" | "unanswered"; flagged: boolean };
const FILTERS = ["all", "wrong", "unanswered", "correct", "flagged"] as const;

export function ResultGrid({ attemptId, items }: { attemptId: string; items: ResultItem[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const shown = items.filter((i) => filter === "all" || (filter === "flagged" ? i.flagged : i.status === filter));
  const first = shown[0]?.index;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={`min-h-9 rounded-full border px-3 text-sm font-medium capitalize ${filter === f ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>
            {f}
          </button>
        ))}
        {first !== undefined && (
          <Link href={`/attempts/${attemptId}?q=${first + 1}`} className="ml-auto min-h-9 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
            Review {shown.length} →
          </Link>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
        {shown.map((i) => (
          <Link key={i.index} href={`/attempts/${attemptId}?q=${i.index + 1}`}
            aria-label={`Question ${i.index + 1}, ${i.status}${i.flagged ? ", flagged" : ""}`}
            className={`flex h-11 items-center justify-center rounded-lg border text-sm font-semibold ${
              i.status === "correct" ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : i.status === "wrong" ? "border-red-400 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300"
              : "border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"} ${i.flagged ? "ring-2 ring-amber-400" : ""}`}>
            {i.index + 1}
          </Link>
        ))}
        {shown.length === 0 && <p className="col-span-full text-sm text-slate-500">Nothing here.</p>}
      </div>
    </section>
  );
}
