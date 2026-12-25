"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { createClient } from "@/lib/supabase/client";
import type { AnswerState, Question, Reveal } from "@/types/db";

export type Result = Reveal & { isCorrect: boolean };

type Args = {
  supabase: ReturnType<typeof createClient>;
  attemptId: string;
  /** The question on screen, and what is saved for it. */
  qid: string;
  q: Question | undefined;
  saved: AnswerState | undefined;
  reviewing: boolean;
  setAnswers: Dispatch<SetStateAction<Record<string, AnswerState>>>;
  onError: (message: string | null) => void;
};

/** Checking answers in practice and review: the picks not checked yet, the results, and the move to the solution. */
export function useChecking({ supabase, attemptId, qid, q, saved, reviewing, setAnswers, onError }: Args) {
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [results, setResults] = useState<Record<string, Result>>({});
  const [checking, setChecking] = useState(false);
  const scrollToResult = useRef(false);
  const resultRef = useRef<HTMLElement>(null);
  const result = results[qid] ?? null;
  const locked = reviewing || result !== null;

  useEffect(() => {
    if (!saved || saved.isCorrect === null || drafts[qid] !== undefined || results[qid]) return;
    supabase.rpc("reveal_answer", { p_attempt_id: attemptId, p_question_id: qid }).then(({ data, error }) => {
      if (error || !data?.[0]) return;
      setResults((prev) => ({ ...prev, [qid]: { ...data[0], isCorrect: saved.isCorrect === true } }));
    });
  }, [supabase, attemptId, qid, saved, drafts, results]);

  // After "Check answer", bring the solution into view (the bottom bar covers the lower edge on phones).
  useEffect(() => {
    if (!result || !scrollToResult.current) return;
    scrollToResult.current = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [result]);

  /** An empty pick is the "I don't know" case: it counts as wrong. */
  async function grade(picked: string[]) {
    if (!q || locked || checking) return;
    setChecking(true);
    onError(null);
    const { data, error } = await supabase.rpc("check_answer", { p_attempt_id: attemptId, p_question_id: qid, p_selected: picked });
    setChecking(false);
    const r = data?.[0];
    if (error || !r) return onError(error?.message ?? "Could not check answer");
    scrollToResult.current = true;
    setResults((prev) => ({ ...prev, [qid]: { isCorrect: r.is_correct, correct_answers: r.correct_answers, explanation: r.explanation } }));
    setAnswers((prev) => ({ ...prev, [qid]: { selected: picked, isCorrect: r.is_correct } }));
  }

  async function showAnswer() {
    setDrafts((prev) => ({ ...prev, [qid]: [] })); // what was ticked is not the answer given
    await grade([]);
  }

  function retry() {
    setResults((prev) => {
      const n = { ...prev };
      delete n[qid];
      return n;
    });
    setDrafts((prev) => ({ ...prev, [qid]: [] }));
  }

  return { drafts, setDrafts, result, locked, checking, resultRef, grade, showAnswer, retry };
}
