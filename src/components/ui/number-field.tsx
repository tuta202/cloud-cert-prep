"use client";

import { IconMinus, IconPlus } from "@/components/ui/icons";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/cn";

type Props = {
  name?: string;
  value: number;
  onValueChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  className?: string;
  "aria-label"?: string;
};

/** Number input with − / + buttons instead of the browser's tiny spinner arrows. */
export function NumberField({
  name,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  className,
  "aria-label": ariaLabel,
}: Props) {
  const clamp = (n: number) =>
    Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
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
        onClick={() => onValueChange(clamp(value - step))}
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
        value={value}
        onChange={(e) =>
          onValueChange(
            e.target.value === "" ? min : clamp(Number(e.target.value)),
          )
        }
        className="no-spin h-full min-w-0 flex-1 bg-transparent text-center font-medium tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label="Increase"
        disabled={value >= max}
        onClick={() => onValueChange(clamp(value + step))}
        className={btn}
      >
        <IconPlus className="size-4" />
      </button>
    </div>
  );
}
