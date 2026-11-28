"use client";

import { useState } from "react";
import { Field } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";

type PoolOption = { value: string; label: string; n: number };

/**
 * Which questions to practice: a pool (all, not answered, wrong, bookmarked, with notes) or a range of question numbers.
 * Submits `source` ("range" for a range) plus `from` / `to` when a range is chosen.
 */
export function PracticePool({ label, options, max }: { label: string; options: PoolOption[]; max: number }) {
  const [source, setSource] = useState("all");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(max);

  return (
    <div className="space-y-3">
      <Field group label={label}>
        <Select
          name="source"
          aria-label="Questions to practice"
          value={source}
          onValueChange={setSource}
          options={[
            ...options.map((o) => ({ value: o.value, label: o.label, meta: String(o.n), disabled: o.n === 0 })),
            { value: "range", label: "A range of questions" },
          ]}
        />
      </Field>
      {source === "range" && (
        <div className="grid grid-cols-2 gap-3">
          <Field group label="From question">
            <NumberField
              aria-label="First question number"
              name="from"
              min={1}
              max={max}
              value={from}
              onValueChange={(n) => {
                setFrom(n);
                if (n > to) setTo(n);
              }}
            />
          </Field>
          <Field group label="To question">
            <NumberField
              aria-label="Last question number"
              name="to"
              min={1}
              max={max}
              value={to}
              onValueChange={(n) => {
                setTo(n);
                if (n < from) setFrom(n);
              }}
            />
          </Field>
        </div>
      )}
    </div>
  );
}
