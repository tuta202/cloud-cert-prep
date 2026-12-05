"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { providerLabel, providerRank } from "@/lib/providers";

export type AccessExam = { id: string; code: string; title: string; provider: string; question_count: number };

/** Tick the exams a user may use. Submits every ticked exam id as `exam`, plus the `userId`. */
export function AccessForm({ userId, exams, initial, action }: { userId: string; exams: AccessExam[]; initial: string[]; action: (formData: FormData) => void | Promise<void> }) {
  const [selected, setSelected] = useState(() => new Set(initial));
  const [filter, setFilter] = useState("");

  const sections = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const shown = exams.filter((e) => !needle || `${e.code} ${e.title}`.toLowerCase().includes(needle));
    const by = new Map<string, AccessExam[]>();
    for (const e of shown) by.set(e.provider, [...(by.get(e.provider) ?? []), e]);
    return [...by].sort(([a], [b]) => providerRank(a) - providerRank(b) || a.localeCompare(b));
  }, [exams, filter]);

  const set = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const changed = selected.size !== initial.length || initial.some((id) => !selected.has(id));
  useLeaveWarning(changed, "The exams you ticked are not saved. Leave this page and lose them?");

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="userId" value={userId} />
      {[...selected].map((id) => <input key={id} type="hidden" name="exam" value={id} />)}

      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 bg-surface/95 px-1 py-3 backdrop-blur">
        <Input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter exams" aria-label="Filter exams" className="max-w-xs" />
        <p className="text-meta text-fg-muted tabular-nums" aria-live="polite">{selected.size} of {exams.length} exams selected</p>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => set(exams.map((e) => e.id), false)}>Clear all</Button>
          <Button size="md" disabled={!changed}>Save access</Button>
        </div>
      </div>

      {sections.length === 0 && <p className="text-meta text-fg-muted">No exams match.</p>}
      {sections.map(([provider, list]) => {
        const ids = list.map((e) => e.id);
        const all = ids.every((id) => selected.has(id));
        return (
          <fieldset key={provider} className="space-y-3">
            <legend className="flex w-full items-center gap-3 text-card font-semibold">
              {providerLabel(provider)}
              <span className="text-meta font-normal text-fg-muted tabular-nums">{ids.filter((id) => selected.has(id)).length}/{ids.length}</span>
              <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => set(ids, !all)}>
                {all ? "Clear vendor" : "Select vendor"}
              </Button>
            </legend>
            <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((e) => (
                <li key={e.id}>
                  <Checkbox
                    label={`${e.title} · ${e.question_count.toLocaleString("en-US")} q`}
                    checked={selected.has(e.id)}
                    onChange={(ev) => set([e.id], ev.target.checked)}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
    </form>
  );
}
