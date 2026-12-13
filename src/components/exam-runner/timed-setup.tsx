"use client";

import { useState } from "react";
import { startTimed } from "@/app/(app)/exams/[code]/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Field } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";

type Pools = { all: number; unanswered: number; wrong: number; bookmarked: number; noted: number };
type Props = { examId: string; code: string; defaultTotal: number; defaultMinutes: number; pools: Pools };
type Mode = "full" | "custom";

export function TimedSetup({ examId, code, defaultTotal, defaultMinutes, pools }: Props) {
  const fullCount = Math.min(defaultTotal, pools.all);
  const [mode, setMode] = useState<Mode>("full");
  const [count, setCount] = useState(fullCount);
  const [minutes, setMinutes] = useState(defaultMinutes);
  const [source, setSource] = useState("all");
  const [shuffle, setShuffle] = useState(true);

  // An exam cannot have more questions than its pool holds, so the number is capped instead of silently shrinking later.
  const cap = Math.max(1, pools[source as keyof Pools] ?? pools.all);
  const effCount = Math.min(count, cap);
  const total = mode === "full" ? fullCount : effCount;
  const duration = mode === "full" ? defaultMinutes : minutes;

  const options: { value: Mode; label: string; hint: string }[] = [
    { value: "full", label: "Full mock exam", hint: `${fullCount} questions · ${defaultMinutes} min` },
    { value: "custom", label: "Customize", hint: "Choose the number of questions, the time and the pool" },
  ];

  return (
    <form action={startTimed} className="mt-5 space-y-4">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="code" value={code} />
      <div role="radiogroup" aria-label="Exam type" className="grid gap-2">
        {options.map((o) => {
          const active = mode === o.value;
          return (
            <button
              type="button"
              key={o.value}
              role="radio"
              aria-checked={active}
              onClick={() => setMode(o.value)}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors duration-150",
                active ? "border-brand bg-brand-subtle ring-1 ring-brand" : "border-border hover:border-fg-subtle hover:bg-surface-2",
              )}
            >
              <span>
                <span className="block text-meta font-semibold">{o.label}</span>
                <span className="text-label text-fg-muted">{o.hint}</span>
              </span>
              <span className={cn("size-4 shrink-0 rounded-full border", active ? "border-4 border-brand bg-surface" : "border-border")} aria-hidden />
            </button>
          );
        })}
      </div>

      {mode === "full" ? (
        <>
          <input type="hidden" name="count" value={fullCount} />
          <input type="hidden" name="minutes" value={defaultMinutes} />
          <input type="hidden" name="source" value="all" />
          <input type="hidden" name="shuffle" value="on" />
        </>
      ) : (
        <div className="grid grid-cols-2 gap-4 rounded-lg border border-border-subtle p-4">
          <Field group label="Questions" hint={`Up to ${cap} in this pool`}>
            <NumberField aria-label="Number of questions" name="count" min={1} max={cap} value={effCount} onValueChange={setCount} />
          </Field>
          <Field group label="Minutes">
            <NumberField aria-label="Duration in minutes" name="minutes" min={1} max={600} step={5} value={minutes} onValueChange={setMinutes} />
          </Field>
          <Field group label="Question pool" className="col-span-2">
            <Select
              name="source"
              aria-label="Question pool"
              value={source}
              onValueChange={setSource}
              options={[
                { value: "all", label: "All questions", meta: String(pools.all), disabled: pools.all === 0 },
                { value: "unanswered", label: "Not answered yet", meta: String(pools.unanswered), disabled: pools.unanswered === 0 },
                { value: "wrong", label: "Wrong last time", meta: String(pools.wrong), disabled: pools.wrong === 0 },
                { value: "bookmarked", label: "Bookmarked", meta: String(pools.bookmarked), disabled: pools.bookmarked === 0 },
                { value: "noted", label: "With my notes", meta: String(pools.noted), disabled: pools.noted === 0 },
              ]}
            />
          </Field>
          <Checkbox name="shuffle" label="Shuffle question order" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="col-span-2" />
        </div>
      )}

      <ConfirmSubmit
        size="lg"
        className="w-full"
        title="Start the timed exam?"
        description={`${total} question${total === 1 ? "" : "s"} in ${duration} minutes. The clock starts now and keeps running if you close the tab. It cannot be paused.`}
        confirmLabel="Start exam"
      >
        Start timed exam
      </ConfirmSubmit>
      <p className="text-label text-fg-muted">Your answers count towards your progress once you submit.</p>
    </form>
  );
}
