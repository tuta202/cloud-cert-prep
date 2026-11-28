"use client";

import { useState } from "react";
import { startTimed } from "@/app/(app)/exams/[code]/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconChevronDown } from "@/components/ui/icons";
import { Field } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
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
        <summary className="flex cursor-pointer list-none items-center justify-between select-none px-4 py-3 text-meta font-medium text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
          Customize
          <IconChevronDown className="size-4 transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-2 gap-4 border-t border-border-subtle p-4">
          <Field group label="Questions">
            <NumberField aria-label="Number of questions" name="count" min={1} max={1000} value={count} onValueChange={setCount} />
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
                { value: "all", label: "All questions" },
                { value: "unanswered", label: "Not answered yet" },
                { value: "wrong", label: "Answered wrong last time" },
                { value: "bookmarked", label: "Bookmarked" },
                { value: "noted", label: "With my notes" },
              ]}
            />
          </Field>
          <Checkbox name="shuffle" label="Shuffle question order" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="col-span-2" />
        </div>
      </details>

      <Button size="lg" className="w-full">
        Start timed exam
      </Button>
      <p className="text-label text-fg-muted">The timer runs on the server, so it keeps counting if you close the tab.</p>
    </form>
  );
}
