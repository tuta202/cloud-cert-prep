import type { AnswerState } from "@/types/db";

/** What the runner shows about the attempt as a whole. Positions are 0-based, in exam order. */
export function examProgress({
  questionIds,
  answers,
  answerCounts,
  flagged,
  live,
}: {
  questionIds: string[];
  answers: Record<string, AnswerState>;
  /** How many picks each loaded question needs. */
  answerCounts: Record<string, number | undefined>;
  flagged: Set<string>;
  live: boolean;
}) {
  const all = Object.values(answers);
  return {
    answeredCount: all.filter((a) => a.isCorrect !== null || (live && a.selected.length > 0)).length,
    correctCount: all.filter((a) => a.isCorrect === true).length,
    unansweredAt: questionIds.flatMap((id, i) => ((answers[id]?.selected.length ?? 0) > 0 ? [] : [i])),
    // Started but not finished (e.g. 1 of 2 picks, or 1 of 3 rows): graded wrong, so worth a second look.
    incompleteAt: questionIds.flatMap((id, i) => {
      const picked = answers[id]?.selected.length ?? 0;
      const need = answerCounts[id];
      return picked > 0 && need !== undefined && picked < need ? [i] : [];
    }),
    flaggedAt: questionIds.flatMap((id, i) => (flagged.has(id) ? [i] : [])),
  };
}

export type Pace = "ahead" | "on" | "behind";

/** Timed exam: time left per unanswered question, and whether the answered share keeps up with the time used. */
export function examPace({ remaining, durationSec, answeredCount, total }: { remaining: number | null; durationSec: number | null; answeredCount: number; total: number }): {
  perQuestion: number | null;
  pace: Pace | null;
} {
  const leftToDo = Math.max(0, total - answeredCount);
  const perQuestion = remaining !== null && leftToDo > 0 ? Math.floor(remaining / leftToDo) : null;
  if (remaining === null || !durationSec) return { perQuestion, pace: null };
  const used = 1 - remaining / durationSec;
  const done = answeredCount / total;
  return { perQuestion, pace: done >= used + 0.03 ? "ahead" : done >= used - 0.07 ? "on" : "behind" };
}

export function clock(sec: number) {
  const h = Math.floor(sec / 3600);
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
