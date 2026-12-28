"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { questionCard, type StudyRow } from "@/lib/flashcards";
import { createClient } from "@/lib/supabase/client";
import type { PoolItem } from "@/lib/study-pool";
import { CardViewer, type Sides } from "./card-viewer";

function Choices({ row, answers }: { row: StudyRow; answers: boolean }) {
  const card = questionCard(row);
  return (
    <ul className="mt-4 space-y-2">
      {card.choices.map((c) => {
        const right = answers && c.right;
        return (
          <li key={c.label} className={cn("flex items-start gap-3 rounded-lg border px-3 py-2", right ? "border-success bg-success-subtle" : "border-border", answers && !c.right && card.choices.some((x) => x.right) && "opacity-60")}>
            <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-label font-semibold", right ? "bg-success-solid text-white" : "bg-surface-2")}>{c.label}</span>
            <div className="min-w-0 flex-1">
              {/* a grouped row carries its answer after the arrow: the question side stops before it */}
              <Markdown className="[&_p]:my-0">{answers ? c.text : c.text.split("\n\n**→ ")[0]}</Markdown>
              {right && <span className="sr-only">Correct answer</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function sides(row: StudyRow): Sides {
  const card = questionCard(row);
  const rights = card.choices.filter((c) => c.right).length;
  return {
    front: (
      <>
        <p className="mb-2 text-label font-medium text-fg-muted">
          Question {card.number}
          {rights > 1 && ` · select ${rights}`}
        </p>
        <Markdown>{card.question}</Markdown>
        <Choices row={row} answers={false} />
      </>
    ),
    back: (
      <>
        <p className="mb-2 text-label font-medium text-fg-muted">Question {card.number} · answer</p>
        <Choices row={row} answers />
        {card.explanation && <Markdown className="mt-4 border-t border-border-subtle pt-3">{card.explanation}</Markdown>}
      </>
    ),
  };
}

/** Flashcards of exam questions. The answers are fetched a few cards ahead, never the whole bank at once. */
export function ExamCards({ examId, items }: { examId: string; items: PoolItem[] }) {
  const [rows, setRows] = useState<ReadonlyMap<string, StudyRow>>(new Map());
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0); // asking again after a failure
  const asked = useRef(new Set<string>());

  const need = useCallback(
    (indexes: number[]) => {
      const ids = indexes.map((i) => items[i].id).filter((id) => !asked.current.has(id));
      if (!ids.length) return;
      ids.forEach((id) => asked.current.add(id));
      setFailed(false);
      createClient()
        .rpc("study_cards", { p_exam_id: examId, p_question_ids: ids })
        .then(({ data, error }) => {
          if (error) {
            ids.forEach((id) => asked.current.delete(id));
            setFailed(true);
          } else setRows((prev) => new Map([...prev, ...(data as StudyRow[]).map((r) => [r.id, r] as const)]));
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `round` makes a new function, so the viewer asks again
    [examId, items, round],
  );
  const built = useMemo(() => new Map([...rows].map(([id, row]) => [id, sides(row)])), [rows]);

  return (
    <div className="space-y-4">
      {failed && (
        <Card className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-meta" role="alert">
            Could not load the cards.
          </p>
          <Button variant="secondary" onClick={() => setRound(round + 1)}>
            Try again
          </Button>
        </Card>
      )}
      <CardViewer count={items.length} need={need} card={(i) => built.get(items[i].id) ?? null} />
    </div>
  );
}
