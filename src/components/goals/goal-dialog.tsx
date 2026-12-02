"use client";

import { useActionState, useEffect, useState } from "react";
import { deleteGoal, saveGoal, type GoalState } from "@/app/(app)/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { DEFAULT_DAILY_TARGET, MAX_DAILY_TARGET, MIN_DAILY_TARGET, todayIn, type Goal } from "@/lib/goals";

export type GoalExam = { id: string; code: string; title: string; provider: string; logo_url: string | null };

type Props = {
  open: boolean;
  onClose: () => void;
  /** exams the person may use, each with its code and title */
  exams: GoalExam[];
  /** every existing goal: exams that already have one cannot be picked for a new goal */
  goals: Goal[];
  /** the goal being edited, or null to create one */
  editing: Goal | null;
};

/** Create, change or remove the goal of one exam. */
export function GoalDialog({ open, onClose, exams, goals, editing }: Props) {
  return (
    <Dialog open={open} onClose={onClose} label={editing ? "Edit study goal" : "Set a study goal"}>
      <GoalForm exams={exams} goals={goals} editing={editing} onClose={onClose} />
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so every opening starts from a clean state. */
function GoalForm({ exams, goals, editing, onClose }: Omit<Props, "open">) {
  const [saveState, save, saving] = useActionState<GoalState, FormData>(saveGoal, {});
  const [removeState, remove, removing] = useActionState<GoalState, FormData>(deleteGoal, {});
  const free = exams.filter((e) => !goals.some((g) => g.exam_id === e.id));
  const [target, setTarget] = useState(editing?.daily_target ?? DEFAULT_DAILY_TARGET);
  // The day starts and ends where the person is: the browser's own time zone (the database checks it is a real one).
  const [timeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const today = todayIn(timeZone);

  useEffect(() => {
    if (saveState.done || removeState.done) onClose();
  }, [saveState.done, removeState.done, onClose]);

  const error = saveState.error ?? removeState.error;
  const title = editing ? editing.exam_title : null;

  return (
    <div className="space-y-4 p-5">
      <div>
        <h2 className="text-section font-semibold tracking-tight">{editing ? "Edit study goal" : "Set a study goal"}</h2>
        <p className="mt-1 text-label text-fg-muted">
          Pick the exam date and how many questions you want to answer every day. A day counts towards your streak when you reach the target.
        </p>
      </div>

      {!editing && free.length === 0 ? (
        <p className="rounded-lg bg-surface-2 p-3 text-meta text-fg-muted">Every exam you can use already has a goal.</p>
      ) : (
        <form action={save} className="space-y-4">
          <input type="hidden" name="timeZone" value={timeZone} />
          {editing ? (
            <>
              <input type="hidden" name="examId" value={editing.exam_id} />
              <Field label="Exam" group><p className="text-body font-medium">{title}</p></Field>
            </>
          ) : (
            <Field label="Exam" group>
              <Select
                name="examId"
                aria-label="Exam"
                options={free.map((e) => ({ value: e.id, label: e.title, meta: e.code }))}
              />
            </Field>
          )}

          <Field label="Exam date" hint="Optional. Leave it empty if you have not booked the exam yet.">
            <Input type="date" name="examDate" min={today} defaultValue={editing?.exam_date ?? ""} />
          </Field>

          <Field label="Questions per day" group>
            <NumberField
              name="dailyTarget" aria-label="Questions per day"
              value={target} onValueChange={setTarget} min={MIN_DAILY_TARGET} max={MAX_DAILY_TARGET} step={5}
            />
          </Field>

          <p className="text-label text-fg-muted">Your day runs on your computer&apos;s time zone ({timeZone}).</p>

          {error && <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">{error}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button disabled={saving || removing}>{saving ? "Saving…" : "Save goal"}</Button>
          </div>
        </form>
      )}

      {editing && (
        <form action={remove} className="border-t border-border pt-4">
          <input type="hidden" name="examId" value={editing.exam_id} />
          <p className="mb-2 text-label text-fg-muted">Removing the goal keeps your answers. Set it again later and your streak comes back.</p>
          <Button variant="secondary" size="sm" disabled={saving || removing}>{removing ? "Removing…" : "Remove this goal"}</Button>
        </form>
      )}
    </div>
  );
}
