"use client";

import { useState } from "react";
import { startTimed } from "@/app/(app)/exams/[code]/actions";

type Props = { examId: string; code: string; defaultTotal: number; defaultMinutes: number; available: number };
type Preset = { label: string; hint: string; count: number; minutes: number; source: string };

export function TimedSetup({ examId, code, defaultTotal, defaultMinutes, available }: Props) {
  const presets: Preset[] = [
    { label: "Full mock exam", hint: `${defaultTotal} questions · ${defaultMinutes} min`, count: Math.min(defaultTotal, available), minutes: defaultMinutes, source: "all" },
    { label: "Quick quiz", hint: "10 questions · 15 min", count: 10, minutes: 15, source: "all" },
    { label: "My weak spots", hint: "25 wrong answers · 30 min", count: 25, minutes: 30, source: "wrong" },
  ];
  const [count, setCount] = useState(presets[0].count);
  const [minutes, setMinutes] = useState(presets[0].minutes);
  const [source, setSource] = useState("all");
  const [shuffle, setShuffle] = useState(true);

  const input = "w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950";
  return (
    <form action={startTimed} className="mt-4 space-y-4">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="code" value={code} />
      <div className="grid gap-2">
        {presets.map((p) => {
          const active = count === p.count && minutes === p.minutes && source === p.source;
          return (
            <button type="button" key={p.label} aria-pressed={active}
              onClick={() => { setCount(p.count); setMinutes(p.minutes); setSource(p.source); }}
              className={`rounded-xl border-2 p-3 text-left ${active ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : "border-slate-200 dark:border-slate-700"}`}>
              <span className="block font-semibold">{p.label}</span>
              <span className="text-sm text-slate-500">{p.hint}</span>
            </button>
          );
        })}
      </div>
      <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-semibold">Customize</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <label className="space-y-1">Questions
            <input name="count" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(Number(e.target.value))} className={input} />
          </label>
          <label className="space-y-1">Minutes
            <input name="minutes" type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={input} />
          </label>
          <label className="col-span-2 space-y-1">Question pool
            <select name="source" value={source} onChange={(e) => setSource(e.target.value)} className={input}>
              <option value="all">All questions</option>
              <option value="unanswered">Not answered yet</option>
              <option value="wrong">Answered wrong last time</option>
              <option value="bookmarked">Bookmarked</option>
              <option value="noted">With my notes</option>
            </select>
          </label>
          <label className="col-span-2 flex items-center gap-2">
            <input name="shuffle" type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="size-4" />
            Shuffle question order
          </label>
        </div>
      </details>
      <button className="min-h-11 w-full rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700">Start timed exam</button>
      <p className="text-xs text-slate-500">Answers are revealed only after you submit. The timer keeps running on the server if you close the tab.</p>
    </form>
  );
}
