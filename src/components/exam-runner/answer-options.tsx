"use client";

import { Markdown } from "@/components/markdown";
import { IconCheck, IconStrike, IconX } from "@/components/ui/icons";
import { valueOfRow, type GroupRow } from "@/lib/grouped";
import { letter } from "@/types/db";
import { FS_BASE, FS_META } from "./reading-size";

/** HOTSPOT / DRAG DROP style: one row per statement, each with its own choices (see src/lib/grouped.ts). */
export function GroupedRows({ groups, selected, correct, locked, onPick }: { groups: GroupRow[]; selected: string[]; correct: string[] | null; locked: boolean; onPick: (rowId: string, choice: string) => void }) {
  return (
    <div role="group" aria-label="Answer each row" className="mt-4 space-y-2">
      {groups.map((g) => {
        const picked = valueOfRow(selected, g.id);
        const right = correct ? valueOfRow(correct, g.id) : undefined;
        const showPrompt = g.prompt !== "" && !/^blank\d*$/i.test(g.prompt);
        return (
          <div key={g.id} role="radiogroup" aria-label={`Row ${g.id}`} className="rounded-lg border border-border p-3">
            {showPrompt && <Markdown className={`[&_p]:my-0 prose-p:leading-relaxed ${FS_BASE}`}>{g.prompt}</Markdown>}
            <div className={`flex flex-wrap gap-2 ${showPrompt ? "mt-3" : ""}`}>
              {g.choices.map((c) => {
                const on = picked === c;
                const isRight = locked && right === c;
                const style = locked
                  ? isRight
                    ? "border-success bg-success-subtle text-success-fg ring-1 ring-success"
                    : on
                      ? "border-danger bg-danger-subtle text-danger-fg ring-1 ring-danger"
                      : "border-border opacity-60"
                  : on
                    ? "border-brand bg-brand-subtle text-brand-fg ring-1 ring-brand"
                    : "border-border hover:border-fg-subtle hover:bg-surface-2";
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked}
                    onClick={() => onPick(g.id, c)}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 font-medium transition-colors duration-150 ${FS_META} ${style}`}
                  >
                    {c}
                    {isRight && <IconCheck className="size-4 shrink-0" />}
                    {locked && on && !isRight && <IconX className="size-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OptionList({
  options,
  required,
  selected,
  correct,
  struck,
  locked,
  onToggle,
  onStrike,
}: {
  options: string[];
  required: number;
  selected: string[];
  correct: string[] | null;
  struck: string[];
  locked: boolean;
  onToggle: (i: number) => void;
  onStrike: (l: string) => void;
}) {
  return (
    <div role={required === 1 ? "radiogroup" : "group"} aria-label="Answer options" className="mt-4 space-y-1.5 sm:space-y-2">
      {options.map((opt, i) => {
        const l = letter(i);
        const on = selected.includes(l);
        const isRight = correct?.includes(l);
        const crossed = !locked && struck.includes(l);
        const style = locked
          ? isRight
            ? "border-success bg-success-subtle ring-1 ring-success"
            : on
              ? "border-danger bg-danger-subtle ring-1 ring-danger"
              : "border-border opacity-70"
          : on
            ? "border-brand bg-brand-subtle ring-1 ring-brand"
            : crossed
              ? "border-dashed border-border opacity-60 hover:opacity-100"
              : "border-border hover:border-fg-subtle hover:bg-surface-2";
        return (
          <div key={l} className="relative">
            <button
              type="button"
              onClick={() => onToggle(i)}
              aria-pressed={on}
              disabled={locked}
              className={`flex min-h-11 w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 sm:gap-3 sm:px-3.5 sm:py-2.5 ${locked ? "" : "pr-11 sm:pr-14"} ${style}`}
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center text-label font-semibold ${required > 1 ? "rounded-md" : "rounded-full"} ${
                  locked && isRight ? "bg-success-solid text-white" : locked && on ? "bg-danger-solid text-white" : on ? "bg-brand text-on-brand" : "bg-surface-2 text-fg ring-1 ring-border"
                }`}
              >
                {l}
              </span>
              <span className={`min-w-0 flex-1 ${crossed ? "line-through decoration-fg-muted" : ""}`}>
                <Markdown zoom={false} className={`[&_p]:my-0 prose-p:leading-normal sm:prose-p:leading-relaxed ${FS_BASE}`}>{opt}</Markdown>
              </span>
              {locked && isRight && <IconCheck className="mt-1 size-5 shrink-0 text-success-fg" />}
              {locked && on && !isRight && <IconX className="mt-1 size-5 shrink-0 text-danger-fg" />}
            </button>
            {!locked && (
              <button
                type="button"
                onClick={() => onStrike(l)}
                aria-pressed={crossed}
                aria-label={`Cross out option ${l}`}
                title={crossed ? "Bring this option back" : "Cross out this option"}
                className={`absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md transition-colors sm:right-2 ${
                  crossed ? "bg-surface-2 text-fg" : "text-fg-subtle hover:bg-surface-2 hover:text-fg"
                }`}
              >
                <IconStrike className="size-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
