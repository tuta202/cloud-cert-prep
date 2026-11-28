"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Markdown } from "@/components/markdown";
import { QUESTION_COLUMNS, letter, type AnswerState, type Question, type Reveal } from "@/types/db";
import { GRID_PAGE_SIZE, QuestionGrid } from "./question-grid";
import { NoteEditor } from "./note-editor";

type Result = Reveal & { isCorrect: boolean };

async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

type Props = {
  attemptId: string; examCode: string; examTitle: string; questionIds: string[]; initialIndex: number;
  mode: "practice" | "timed" | "exam"; status: "in_progress" | "submitted" | "expired";
  deadlineAt: string | null; serverNow: string;
};

function clock(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function ExamRunner({ attemptId, examCode, examTitle, questionIds, initialIndex, mode, status, deadlineAt, serverNow }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const reviewing = status !== "in_progress";
  const live = mode !== "practice" && !reviewing; // taking a timed exam right now
  const total = questionIds.length;

  const [index, setIndex] = useState(initialIndex);
  const [gridPage, setGridPage] = useState<number | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [questions, setQuestions] = useState<Record<string, Question>>({});
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [noted, setNoted] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [results, setResults] = useState<Record<string, Result>>({});
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const submitting_ = useRef(false);

  const qid = questionIds[index];
  const q = questions[qid];
  const saved = answers[qid];
  const result = results[qid] ?? null;
  const selected = live ? (saved?.selected ?? []) : (drafts[qid] ?? saved?.selected ?? []);
  const locked = reviewing || result !== null;
  const required = q?.answer_count ?? 1;
  const answeredCount = Object.values(answers).filter((a) => a.isCorrect !== null || (live && a.selected.length > 0)).length;
  const correctCount = Object.values(answers).filter((a) => a.isCorrect === true).length;
  const flaggedCount = Object.values(answers).filter((a) => a.flagged).length;
  const page = gridPage ?? Math.floor(index / GRID_PAGE_SIZE);

  // Initial load of this attempt's answers, plus the user's bookmarks and noted questions.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [ans, bm, nt] = await Promise.all([
          fetchAll<{ question_id: string; selected: string[]; is_correct: boolean | null; flagged: boolean }>((f, t) =>
            supabase.from("attempt_answers").select("question_id, selected, is_correct, flagged").eq("attempt_id", attemptId).range(f, t)),
          fetchAll<{ question_id: string }>((f, t) => supabase.from("question_bookmarks").select("question_id").range(f, t)),
          fetchAll<{ question_id: string }>((f, t) => supabase.from("question_notes").select("question_id").range(f, t)),
        ]);
        if (cancelled) return;
        setAnswers(Object.fromEntries(ans.map((a) => [a.question_id, { selected: a.selected, isCorrect: a.is_correct, flagged: a.flagged }])));
        setBookmarks(new Set(bm.map((b) => b.question_id)));
        setNoted(new Set(nt.map((n) => n.question_id)));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load progress");
      }
    })();
    return () => { cancelled = true; };
  }, [supabase, attemptId]);

  // Load the current question plus a window around it.
  useEffect(() => {
    const ids = questionIds.slice(Math.max(0, index - 1), index + 5).filter((id) => !questions[id]);
    if (ids.length === 0) return;
    supabase.from("questions").select(QUESTION_COLUMNS).in("id", ids).then(({ data, error }) => {
      if (error) return setError(error.message);
      setQuestions((prev) => ({ ...prev, ...Object.fromEntries((data as Question[]).map((x) => [x.id, x])) }));
    });
  }, [supabase, questionIds, index, questions]);

  // Re-show the solution for questions that were already checked.
  useEffect(() => {
    if (!saved || saved.isCorrect === null || drafts[qid] !== undefined || results[qid]) return;
    supabase.rpc("reveal_answer", { p_attempt_id: attemptId, p_question_id: qid }).then(({ data, error }) => {
      if (error || !data?.[0]) return;
      setResults((prev) => ({ ...prev, [qid]: { ...data[0], isCorrect: saved.isCorrect === true } }));
    });
  }, [supabase, attemptId, qid, saved, drafts, results]);

  // Remember where the user stopped.
  useEffect(() => {
    if (reviewing) return;
    const t = setTimeout(() => { void supabase.from("attempts").update({ current_index: index }).eq("id", attemptId); }, 500);
    return () => clearTimeout(t);
  }, [supabase, attemptId, index, reviewing]);

  const go = useCallback((i: number) => {
    setIndex(Math.min(Math.max(i, 0), total - 1));
    setGridPage(null);
    setGridOpen(false);
    window.scrollTo({ top: 0 });
  }, [total]);

  /** Save the live-exam answer immediately; saves are chained so they cannot arrive out of order. */
  function persist(selectedNow: string[], flagged: boolean) {
    const id = qid;
    setAnswers((prev) => ({ ...prev, [id]: { selected: selectedNow, isCorrect: null, flagged } }));
    saveChain.current = saveChain.current.then(async () => {
      const { error } = await supabase.rpc("save_answer", {
        p_attempt_id: attemptId, p_question_id: id, p_selected: selectedNow, p_flagged: flagged,
      });
      if (error) setError(`Could not save your answer: ${error.message}`);
    });
  }

  function toggleFlag() {
    persist(answers[qid]?.selected ?? [], !(answers[qid]?.flagged ?? false));
  }

  async function submit() {
    if (submitting_.current) return;
    submitting_.current = true;
    setSubmitting(true);
    await saveChain.current;
    const { error } = await supabase.rpc("submit_attempt", { p_attempt_id: attemptId });
    if (error) {
      setError(error.message);
      submitting_.current = false;
      setSubmitting(false);
      return;
    }
    router.push(`/attempts/${attemptId}/result`);
  }
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });

  // Countdown from the server deadline, corrected for clock skew between server and browser.
  useEffect(() => {
    if (!live || !deadlineAt) return;
    const offset = Date.parse(serverNow) - Date.now();
    const deadline = Date.parse(deadlineAt);
    const tick = () => {
      const r = Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
      setRemaining(r);
      if (r === 0) void submitRef.current();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [live, deadlineAt, serverNow]);

  function toggle(i: number) {
    if (locked || !q || i >= q.options.length) return;
    const l = letter(i);
    if (live) {
      const cur = answers[qid]?.selected ?? [];
      const next = required === 1 ? [l] : cur.includes(l) ? cur.filter((x) => x !== l) : cur.length >= required ? cur : [...cur, l];
      if (next !== cur) persist(next, answers[qid]?.flagged ?? false);
      return;
    }
    setDrafts((prev) => {
      const cur = prev[qid] ?? saved?.selected ?? [];
      if (required === 1) return { ...prev, [qid]: [l] };
      if (cur.includes(l)) return { ...prev, [qid]: cur.filter((x) => x !== l) };
      return cur.length >= required ? prev : { ...prev, [qid]: [...cur, l] };
    });
  }

  async function check() {
    if (!q || locked || checking || selected.length !== required) return;
    setChecking(true);
    setError(null);
    const { data, error } = await supabase.rpc("check_answer", { p_attempt_id: attemptId, p_question_id: qid, p_selected: selected });
    setChecking(false);
    const r = data?.[0];
    if (error || !r) return setError(error?.message ?? "Could not check answer");
    setResults((prev) => ({ ...prev, [qid]: { isCorrect: r.is_correct, correct_answers: r.correct_answers, explanation: r.explanation } }));
    setAnswers((prev) => ({ ...prev, [qid]: { selected, isCorrect: r.is_correct, flagged: false } }));
  }

  function retry() {
    setResults((prev) => { const n = { ...prev }; delete n[qid]; return n; });
    setDrafts((prev) => ({ ...prev, [qid]: [] }));
  }

  async function toggleBookmark() {
    const on = bookmarks.has(qid);
    setBookmarks((prev) => { const n = new Set(prev); if (on) n.delete(qid); else n.add(qid); return n; });
    const { error } = on
      ? await supabase.from("question_bookmarks").delete().eq("question_id", qid)
      : await supabase.from("question_bookmarks").insert({ question_id: qid });
    if (error) {
      setError(error.message);
      setBookmarks((prev) => { const n = new Set(prev); if (on) n.add(qid); else n.delete(qid); return n; });
    }
  }

  const onHasNote = useCallback((id: string, has: boolean) => {
    setNoted((prev) => { const n = new Set(prev); if (has) n.add(id); else n.delete(id); return n; });
  }, []);

  // Keyboard shortcuts (A–F choose, Enter check/next, ←/→ navigate). Handler kept fresh via ref.
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (e) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "arrowright") go(index + 1);
      else if (k === "arrowleft") go(index - 1);
      else if (k === "enter") { e.preventDefault(); if (locked) go(index + 1); else void check(); }
      else if (k.length === 1 && k >= "a" && k <= "f") toggle(k.charCodeAt(0) - 97);
      else if (k.length === 1 && k >= "1" && k <= "6") toggle(Number(k) - 1);
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const actionBar = (
    <div className="flex items-center gap-2">
      <button onClick={() => go(index - 1)} disabled={index === 0} className="min-h-12 flex-1 rounded-xl border border-slate-300 font-semibold disabled:opacity-40 dark:border-slate-700 sm:flex-none sm:px-5">
        ← Prev
      </button>
      {live || reviewing ? null : locked ? (
        <button onClick={retry} className="min-h-12 flex-1 rounded-xl border border-slate-300 font-semibold dark:border-slate-700 sm:flex-none sm:px-5">Retry</button>
      ) : (
        <button onClick={check} disabled={!q || selected.length !== required || checking} className="min-h-12 flex-[1.4] rounded-xl bg-blue-600 font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500 dark:disabled:bg-slate-700 sm:flex-none sm:px-6">
          {checking ? "Checking…" : "Check answer"}
        </button>
      )}
      <button onClick={() => go(index + 1)} disabled={index >= total - 1} className={`min-h-12 flex-1 rounded-xl font-semibold disabled:opacity-40 sm:flex-none sm:px-5 ${locked || live ? "bg-blue-600 text-white" : "border border-slate-300 dark:border-slate-700"}`}>
        Next →
      </button>
      <button onClick={() => setGridOpen(true)} aria-label="Open question list" className="min-h-12 w-12 rounded-xl border border-slate-300 text-lg dark:border-slate-700 lg:hidden">☰</button>
    </div>
  );

  const grid = (
    <QuestionGrid questionIds={questionIds} index={index} page={page} answers={answers} bookmarks={bookmarks} noted={noted} onPage={setGridPage} onGo={go} />
  );

  return (
    <div className="pb-28 lg:pb-0">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start lg:gap-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {reviewing ? (
              <Link href={`/attempts/${attemptId}/result`} className="text-blue-600 hover:underline">← Results</Link>
            ) : (
              <Link href={`/exams/${examCode}`} className="text-blue-600 hover:underline">← {examTitle}</Link>
            )}
            <span className="text-slate-500">
              {live ? `${answeredCount}/${total} answered${flaggedCount ? ` · ${flaggedCount} flagged` : ""}` : reviewing ? "Review" : `${answeredCount} checked · ${correctCount} correct`}
            </span>
          </div>

          {live && (
            <div className="sticky top-14 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:mx-0 sm:rounded-xl sm:border">
              <div role="timer" aria-label="Time remaining" className={`font-mono text-2xl font-bold tabular-nums ${remaining !== null && remaining <= 60 ? "text-red-600" : remaining !== null && remaining <= 600 ? "text-amber-600" : ""}`}>
                {remaining === null ? "--:--" : clock(remaining)}
              </div>
              <button onClick={() => setConfirmOpen(true)} disabled={submitting} className="min-h-10 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-50">
                {submitting ? "Submitting…" : "Submit exam"}
              </button>
            </div>
          )}

          <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <header className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">Question {index + 1} / {total}{q && <span className="font-normal text-slate-400"> · #{q.number}</span>}</p>
                {required > 1 && <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">Choose {required}</span>}
              </div>
              {live ? (
                <button onClick={toggleFlag} aria-pressed={saved?.flagged ?? false} className={`min-h-10 shrink-0 rounded-lg border px-3 text-sm font-medium ${saved?.flagged ? "border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400"}`}>
                  {saved?.flagged ? "⚑ Flagged" : "⚐ Flag for review"}
                </button>
              ) : (
              <button onClick={toggleBookmark} aria-pressed={bookmarks.has(qid)} className={`min-h-10 shrink-0 rounded-lg border px-3 text-sm font-medium ${bookmarks.has(qid) ? "border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400"}`}>
                {bookmarks.has(qid) ? "★ Bookmarked" : "☆ Bookmark"}
              </button>
              )}
            </header>

            {!q ? (
              <div className="space-y-3" aria-busy="true">
                <div className="h-5 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              </div>
            ) : (
              <>
                <Markdown className="prose-lg text-slate-900 dark:text-slate-100">{q.question_text}</Markdown>
                <div role={required === 1 ? "radiogroup" : "group"} aria-label="Answer options" className="mt-5 space-y-3">
                  {q.options.map((opt, i) => {
                    const l = letter(i);
                    const on = selected.includes(l);
                    const isRight = result?.correct_answers.includes(l);
                    const style = locked
                      ? isRight ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950"
                        : on ? "border-red-500 bg-red-50 dark:bg-red-950"
                        : "border-slate-200 opacity-70 dark:border-slate-800"
                      : on ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : "border-slate-200 hover:border-blue-400 dark:border-slate-700";
                    return (
                      <button key={l} type="button" onClick={() => toggle(i)} aria-pressed={on} disabled={locked}
                        className={`flex min-h-14 w-full items-start gap-3 rounded-xl border-2 p-3 text-left transition sm:p-4 ${style}`}>
                        <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center text-xs font-bold ${required > 1 ? "rounded-md" : "rounded-full"} border ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 text-slate-500 dark:border-slate-600"}`}>{l}</span>
                        <span className="min-w-0 flex-1 pt-0.5"><Markdown className="prose-p:my-0">{opt}</Markdown></span>
                        {locked && isRight && <span aria-label="Correct answer" className="text-emerald-600">✓</span>}
                        {locked && on && !isRight && <span aria-label="Your wrong answer" className="text-red-600">✗</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

            <div className="mt-6 hidden border-t border-slate-100 pt-4 dark:border-slate-800 lg:block">{actionBar}</div>

            {result && (
              <section aria-live="polite" className="mt-5 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <p className={`font-semibold ${result.isCorrect ? "text-emerald-600" : "text-red-600"}`}>
                  {result.isCorrect ? "Correct!" : selected.length === 0 ? `Not answered — correct answer: ${result.correct_answers.join(", ")}` : `Incorrect — correct answer: ${result.correct_answers.join(", ")}`}
                </p>
                {result.explanation && <Markdown>{result.explanation}</Markdown>}
              </section>
            )}
          </article>

          <NoteEditor key={qid} questionId={qid} onHasNote={onHasNote} />
          <p className="hidden text-xs text-slate-400 lg:block">Shortcuts: A–F choose · Enter check / next · ← → navigate</p>
        </div>

        <aside className="hidden lg:sticky lg:top-20 lg:block">{grid}</aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 lg:hidden">
        {actionBar}
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Submit exam">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 dark:bg-slate-900">
            <h2 className="text-lg font-bold">Submit exam?</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {total - answeredCount > 0 ? `${total - answeredCount} unanswered question(s) will be marked wrong. ` : "All questions answered. "}
              {flaggedCount > 0 && `${flaggedCount} flagged. `}You cannot change answers after submitting.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmOpen(false)} className="min-h-11 flex-1 rounded-xl border border-slate-300 font-semibold dark:border-slate-700">Keep going</button>
              <button onClick={() => { setConfirmOpen(false); void submit(); }} className="min-h-11 flex-1 rounded-xl bg-emerald-600 font-semibold text-white">Submit</button>
            </div>
          </div>
        </div>
      )}

      {gridOpen && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/50 lg:hidden" onClick={() => setGridOpen(false)} role="dialog" aria-modal="true" aria-label="Question list">
          <div className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-slate-50 p-3 dark:bg-slate-950" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-end">
              <button onClick={() => setGridOpen(false)} className="min-h-10 rounded-lg px-3 text-sm font-semibold">Close ✕</button>
            </div>
            {grid}
          </div>
        </div>
      )}
    </div>
  );
}
