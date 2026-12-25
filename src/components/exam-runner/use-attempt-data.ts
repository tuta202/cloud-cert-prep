"use client";

import { useCallback, useEffect, useState } from "react";
import type { createClient } from "@/lib/supabase/client";
import { QUESTION_COLUMNS, type AnswerState, type Question } from "@/types/db";

type Args = {
  supabase: ReturnType<typeof createClient>;
  attemptId: string;
  questionIds: string[];
  /** The question on screen: it and its neighbours are fetched. */
  index: number;
  /** Taking a timed exam right now. */
  live: boolean;
  onError: (message: string) => void;
};

/** What the session reads from the database: the answers so far, the questions around the current one, bookmarks, reports and notes. */
export function useAttemptData({ supabase, attemptId, questionIds, index, live, onError }: Args) {
  const [questions, setQuestions] = useState<Record<string, Question>>({});
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [reported, setReported] = useState<Set<string>>(new Set());
  // Which questions have a note (known up front) and the text of the notes loaded so far (fetched with the question window).
  const [noted, setNoted] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [stateLoaded, setStateLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("get_attempt_state", { p_attempt_id: attemptId });
      if (cancelled) return;
      if (error || !data) {
        onError(error?.message ?? "Failed to load progress");
        return;
      }
      const st = data as {
        answers: { question_id: string; selected: string[]; is_correct: boolean | null }[];
        bookmarks: string[];
        notes: string[];
      };
      setAnswers(Object.fromEntries(st.answers.map((a) => [a.question_id, { selected: a.selected, isCorrect: a.is_correct }])));
      setBookmarks(new Set(st.bookmarks));
      setNoted(new Set(st.notes));
      setStateLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, attemptId, onError]);

  useEffect(() => {
    const ids = questionIds.slice(Math.max(0, index - 1), index + 5).filter((id) => !questions[id]);
    if (ids.length === 0) return;
    supabase
      .from("questions")
      .select(QUESTION_COLUMNS)
      .in("id", ids)
      .then(({ data, error }) => {
        if (error) return onError(error.message);
        setQuestions((prev) => ({ ...prev, ...Object.fromEntries((data as Question[]).map((x) => [x.id, x])) }));
      });
  }, [supabase, questionIds, index, questions, onError]);

  // Timed exam: the review screen needs to know how many picks each answered question requires, including the ones answered
  // before a reload, so load those questions too (in small batches to keep the request address short).
  useEffect(() => {
    if (!live || !stateLoaded) return;
    const ids = Object.keys(answers).filter((id) => answers[id].selected.length > 0 && !questions[id]);
    for (let i = 0; i < ids.length; i += 50) {
      supabase
        .from("questions")
        .select(QUESTION_COLUMNS)
        .in("id", ids.slice(i, i + 50))
        .then(({ data, error }) => {
          if (error) return onError(error.message);
          setQuestions((prev) => ({ ...prev, ...Object.fromEntries((data as Question[]).map((x) => [x.id, x])) }));
        });
    }
  }, [supabase, live, stateLoaded, answers, questions, onError]);

  // Note text for the same window of questions, fetched only for the ones that have a note.
  useEffect(() => {
    if (!stateLoaded) return;
    const want = questionIds.slice(Math.max(0, index - 1), index + 5).filter((id) => noted.has(id) && notes[id] === undefined);
    if (want.length === 0) return;
    supabase
      .from("question_notes")
      .select("question_id, content")
      .in("question_id", want)
      .then(({ data, error }) => {
        if (error) return onError(error.message);
        setNotes((prev) => ({ ...prev, ...Object.fromEntries((data ?? []).map((n) => [n.question_id, n.content as string])) }));
      });
  }, [supabase, questionIds, index, stateLoaded, noted, notes, onError]);

  useEffect(() => {
    supabase.rpc("my_reported_question_ids").then(({ data }) => {
      if (Array.isArray(data)) setReported(new Set(data as string[]));
    });
  }, [supabase]);

  const onNoteSaved = useCallback((id: string, content: string | null) => {
    setNotes((prev) => {
      if (content === null) {
        if (!(id in prev)) return prev;
        const n = { ...prev };
        delete n[id];
        return n;
      }
      return prev[id] === content ? prev : { ...prev, [id]: content };
    });
    setNoted((prev) => {
      if (prev.has(id) === (content !== null)) return prev;
      const n = new Set(prev);
      if (content === null) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  const persistNote = useCallback(
    async (questionId: string, content: string) => {
      const { error } =
        content === ""
          ? await supabase.from("question_notes").delete().eq("question_id", questionId)
          : await supabase.from("question_notes").upsert({ question_id: questionId, content, updated_at: new Date().toISOString() }, { onConflict: "user_id,question_id" });
      return error ? error.message : null;
    },
    [supabase],
  );

  return { questions, answers, setAnswers, bookmarks, setBookmarks, reported, setReported, noted, notes, stateLoaded, onNoteSaved, persistNote };
}
