"use client";

import { useState } from "react";
import { startTimed } from "@/app/(app)/exams/[code]/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";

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

  return (
    <form action={startTimed} className="mt-5 space-y-4">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="code" value={code} />
      <div role="radiogroup" aria-label="Exam preset" className="grid gap-2">
        {presets.map((p) => {
          const active = count === p.count && minutes === p.minutes && source === p.source;
          return (
            <button
              type="button"
              key={p.label}
              role="radio"
              aria-checked={active}
              onClick={() => {
                setCount(p.count);
                setMinutes(p.minutes);
                setSource(p.source);
              }}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors duration-150",
                active ? "border-brand bg-brand-subtle ring-1 ring-brand" : "border-border hover:border-fg-subtle hover:bg-surface-2",
              )}
            >
              <span>
                <span className="block text-meta font-semibold">{p.label}</span>
                <span className="text-label text-fg-muted">{p.hint}</span>
              </span>
              <span className={cn("size-4 shrink-0 rounded-full border", active ? "border-4 border-brand bg-surface" : "border-border")} aria-hidden />
            </button>
          );
        })}
      </div>

      <details className="group rounded-lg border border-border">
        <summary className="cursor-pointer select-none px-4 py-2.5 text-meta font-medium text-fg-muted transition-colors hover:text-fg">Customize</summary>
        <div className="grid grid-cols-2 gap-3 border-t border-border-subtle p-4">
          <Field label="Questions">
            <Input name="count" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </Field>
          <Field label="Minutes">
            <Input name="minutes" type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </Field>
          <Field label="Question pool" className="col-span-2">
            <Select name="source" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="all">All questions</option>
              <option value="unanswered">Not answered yet</option>
              <option value="wrong">Answered wrong last time</option>
              <option value="bookmarked">Bookmarked</option>
              <option value="noted">With my notes</option>
            </Select>
          </Field>
          <label className="col-span-2 flex items-center gap-2 text-meta">
            <input name="shuffle" type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="size-4 accent-brand" />
            Shuffle question order
          </label>
        </div>
      </details>

      <Button size="lg" className="w-full">
        Start timed exam
      </Button>
      <p className="text-label text-fg-muted">The timer runs on the server, so it keeps counting if you close the tab.</p>
    </form>
  );
}
