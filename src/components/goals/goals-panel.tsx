"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconPlus, IconTarget } from "@/components/ui/icons";
import { MAX_GOALS, type Goal } from "@/lib/goals";
import { GoalCard } from "./goal-card";
import { GoalDialog, type GoalExam } from "./goal-dialog";

/** The "Study goals" section of the dashboard: a card per goal and the dialog that creates or edits one. */
export function GoalsPanel({ goals, exams }: { goals: Goal[]; exams: GoalExam[] }) {
  const [dialog, setDialog] = useState<{ editing: Goal | null } | null>(null);
  const canAdd = goals.length < MAX_GOALS && exams.some((e) => !goals.some((g) => g.exam_id === e.id));

  return (
    <section className="space-y-4" aria-labelledby="goals-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="goals-heading" className="flex items-center gap-2 text-section font-semibold tracking-tight">
          <IconTarget className="size-5 text-fg-muted" />Study goals
        </h2>
        {goals.length > 0 && canAdd && (
          <Button variant="secondary" size="sm" onClick={() => setDialog({ editing: null })}>
            <IconPlus className="size-4" />Add goal
          </Button>
        )}
      </div>

      {goals.length === 0 ? (
        <Card className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-card font-semibold">Set a goal for your exam</p>
            <p className="mt-1 text-meta text-fg-muted">Choose an exam date and a number of questions a day, and keep a streak going until the day.</p>
          </div>
          <Button onClick={() => setDialog({ editing: null })}>Set a goal</Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((g, i) => <GoalCard key={g.exam_id} goal={g} exam={exams.find((e) => e.id === g.exam_id)} index={i} onEdit={() => setDialog({ editing: g })} />)}
        </div>
      )}

      <GoalDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        exams={exams}
        goals={goals}
        editing={dialog?.editing ?? null}
      />
    </section>
  );
}
