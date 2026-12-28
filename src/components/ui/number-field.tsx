"use client";

import { useState } from "react";
import { IconMinus, IconPlus } from "@/components/ui/icons";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { stepValue, valueAtOrAfter } from "@/lib/number-steps";

type Props = {
  name?: string;
  value: number;
  onValueChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  /** The only numbers there are, ascending, when some between `min` and `max` are missing. */
  values?: number[];
  className?: string;
  "aria-label"?: string;
};

export function NumberField({
  name,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  values,
  className,
  "aria-label": ariaLabel,
}: Props) {
  const clamp = (n: number) =>
    Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
  // with `values`: what has been typed while it is not one of them; forgotten when the value is changed from outside
  const [draft, setDraft] = useState<{ text: string; of: number } | null>(null);
  if (draft && draft.of !== value) setDraft(null);
  const move = (direction: 1 | -1) => {
    setDraft(null);
    onValueChange(values ? stepValue(values, value, direction) : clamp(value + direction * step));
  };
  const type = (text: string) => {
    if (!values) return onValueChange(text === "" ? min : clamp(Number(text)));
    const there = values.includes(Number(text));
    setDraft(there ? null : { text, of: value });
    if (there) onValueChange(Number(text));
  };
  // left (or Enter) on a number there is not: on to the next one there is
  const settle = () => {
    if (values && draft?.text) onValueChange(valueAtOrAfter(values, Number(draft.text)));
    setDraft(null);
  };
  const btn =
    "flex size-10 shrink-0 items-center justify-center text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      className={cn(
        inputClass,
        "flex items-center overflow-hidden p-0 focus-within:border-brand",
        className,
      )}
    >
      <button
        type="button"
        aria-label="Decrease"
        disabled={value <= min}
        onClick={() => move(-1)}
        className={btn}
      >
        <IconMinus className="size-4" />
      </button>
      <input
        name={name}
        aria-label={ariaLabel}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ? draft.text : value}
        onChange={(e) => type(e.target.value)}
        onBlur={settle}
        onKeyDown={(e) => {
          if (!values) return;
          if (e.key === "Enter") settle();
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault(); // the browser would add one, into a gap
          move(e.key === "ArrowUp" ? 1 : -1);
        }}
        className="no-spin h-full min-w-0 flex-1 bg-transparent text-center font-medium tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label="Increase"
        disabled={value >= max}
        onClick={() => move(1)}
        className={btn}
      >
        <IconPlus className="size-4" />
      </button>
    </div>
  );
}
