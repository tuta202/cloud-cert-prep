"use client";

import { useState } from "react";
import { startTimed } from "@/app/(app)/exams/[code]/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { IconChevronDown } from "@/components/ui/icons";
import { Field } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { cn } from "@/lib/cn";

type Pools = { all: number; unanswered: number; wrong: number; bookmarked: number; noted: number };
type Props = { examId: string; code: string; defaultTotal: number; defaultMinutes: number; pools: Pools };
type Preset = { label: string; hint: string; count: number; minutes: number; source: string; disabled?: boolean };

const WEAK_SPOTS = 25;
const QUICK_QUIZ = 10;

export function TimedSetup({ examId, code, defaultTotal, defaultMinutes, pools }: Props) {
  // Shorter sets get the same time per question as the real exam (e.g. 120 min / 50 questions), rounded up to 5 min.
  const pace = defaultMinutes / Math.max(1, defaultTotal);
  const minutesFor = (n: number) => Math.max(5, Math.ceil((n * pace) / 5) * 5);
  const quickCount = Math.min(QUICK_QUIZ, pools.all);
  const weakCount = Math.min(WEAK_SPOTS, pools.wrong);
  const weakMinutes = minutesFor(weakCount);
  const presets: Preset[] = [
    { label: "Full mock exam", hint: `${defaultTotal} questions · ${defaultMinutes} min`, count: Math.min(defaultTotal, pools.all), minutes: defaultMinutes, source: "all" },
    { label: "Quick quiz", hint: `${quickCount} questions · ${minutesFor(quickCount)} min`, count: quickCount, minutes: minutesFor(quickCount), source: "all" },
    {
      label: "My weak spots",
      hint:
        pools.wrong === 0
          ? "No wrong answers yet"
          : pools.wrong > WEAK_SPOTS
            ? `${WEAK_SPOTS} of your ${pools.wrong} wrong answers · ${weakMinutes} min`
            : `${pools.wrong} wrong answer${pools.wrong === 1 ? "" : "s"} · ${weakMinutes} min`,
      count: weakCount,
      minutes: weakMinutes,
      source: "wrong",
      disabled: pools.wrong === 0,
    },
  ];
  const [count, setCount] = useState(presets[0].count);
  const [minutes, setMinutes] = useState(presets[0].minutes);
  const [source, setSource] = useState("all");
  const [shuffle, setShuffle] = useState(true);

  // An exam cannot have more questions than its pool holds, so the number is capped instead of silently shrinking later.
  const cap = Math.max(1, pools[source as keyof Pools] ?? pools.all);
  const effCount = Math.min(count, cap);

  return (
    <form action={startTimed} className="mt-5 space-y-4">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="code" value={code} />
      <div role="radiogroup" aria-label="Exam preset" className="grid gap-2">
        {presets.map((p) => {
          const active = effCount === p.count && minutes === p.minutes && source === p.source;
          return (
            <button
              type="button"
              key={p.label}
              role="radio"
              aria-checked={active}
              disabled={p.disabled}
              onClick={() => {
                setCount(p.count);
                setMinutes(p.minutes);
                setSource(p.source);
              }}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors duration-150",
                active ? "border-brand bg-brand-subtle ring-1 ring-brand" : "border-border hover:border-fg-subtle hover:bg-surface-2",
                p.disabled && "cursor-not-allowed opacity-50 hover:border-border hover:bg-transparent",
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
      </details>

      <ConfirmSubmit
        size="lg"
        className="w-full"
        title="Start the timed exam?"
        description={`${effCount} question${effCount === 1 ? "" : "s"} in ${minutes} minutes. The clock starts now and keeps running if you close the tab. It cannot be paused.`}
        confirmLabel="Start exam"
      >
        Start timed exam
      </ConfirmSubmit>
      <p className="text-label text-fg-muted">Your answers count towards your progress once you submit.</p>
    </form>
  );
}
