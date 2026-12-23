"use client";

import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Markdown } from "@/components/markdown";
import { describeAnswers, groupAnswer, parseGroups } from "@/lib/grouped";
import { useTextScale } from "@/lib/reading-scale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconCheck, IconX } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { QUESTION_COLUMNS, letter, type AnswerState, type Question, type Reveal } from "@/types/db";
import { examPace, examProgress } from "@/lib/exam-progress";
import { reportError, type ReportCategory } from "@/lib/reports";
import { setFocusMode, toggleFocusMode } from "@/lib/use-focus-mode";
import { GRID_PAGE_SIZE, QuestionGrid } from "./question-grid";
import { NoteEditor } from "./note-editor";
import { QuestionHighlights } from "@/components/question-highlights";
import { Explanation } from "./explanation";
import { ReportDialog } from "./report-dialog";
import { GroupedRows, OptionList } from "./answer-options";
import { ActionBar, ExamTopRow, QuestionTools, TimerBar } from "./exam-bars";
import { SubmitDialog } from "./submit-dialog";
import { FS_BASE, FS_LG } from "./reading-size";
import { useAnswerQueue } from "./use-answer-queue";
import { useExamClock } from "./use-exam-clock";
import { useExamKeys } from "./use-exam-keys";
import { useSavedPosition } from "./use-saved-position";
import { useStruckOptions } from "./use-struck-options";
import { SheetView } from "./sheet/sheet-view";
import { SHEET_COOKIE } from "./sheet/preference";
import { SHEET_BOOT_CLASS, SHEET_CLASS } from "./sheet/boot";

type Result = Reveal & { isCorrect: boolean };

type Props = {
  attemptId: string;
  examCode: string;
  examTitle: string;
  questionIds: string[];
  initialIndex: number;
  /** Timed exams: the questions flagged to come back to (kept on the attempt). */
  initialFlagged: string[];
  mode: "practice" | "timed";
  status: "in_progress" | "submitted" | "expired";
  deadlineAt: string | null;
  startedAt: string | null;
  serverNow: string;
  isAdmin?: boolean;
  /** Practice only: the person left the spreadsheet view on. */
  initialSheet?: boolean;
};

export function ExamRunner({ attemptId, examCode, examTitle, questionIds, initialIndex, initialFlagged, mode, status, deadlineAt, startedAt, serverNow, isAdmin = false, initialSheet = false }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { toast } = useToast();
  const reviewing = status !== "in_progress";
  const live = mode !== "practice" && !reviewing; // taking a timed exam right now
  const practicing = !live && !reviewing;
  const total = questionIds.length;

  const [index, setIndex] = useState(initialIndex);
  const [gridPage, setGridPage] = useState<number | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [questions, setQuestions] = useState<Record<string, Question>>({});
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [reportOpen, setReportOpen] = useState(false);
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set(initialFlagged));
  const flagChain = useRef<Promise<unknown>>(Promise.resolve());
  // Which questions have a note (known up front) and the text of the notes loaded so far (fetched with the question window).
  const [noted, setNoted] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [stateLoaded, setStateLoaded] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [results, setResults] = useState<Record<string, Result>>({});
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (error) toast(error, "danger");
  }, [error, toast]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sheetOn, setSheetOn] = useState(initialSheet);
  const [sheetTab, setSheetTab] = useState<"data" | "summary">("data");
  const sheet = practicing && sheetOn;
  const submittingNow = useRef(false);
  // The session is on screen: the cover put up before the first paint of a reload comes off (see sheet/boot.ts).
  useEffect(() => {
    document.documentElement.classList.remove(SHEET_BOOT_CLASS, ...(sheet ? [] : [SHEET_CLASS]));
  }, [sheet]);
  const scrollToResult = useRef(false);
  const resultRef = useRef<HTMLElement>(null);
  const text = useTextScale();
  const strikes = useStruckOptions(attemptId);
  const queue = useAnswerQueue({ supabase, attemptId, live, onError: setError });
  useSavedPosition({ supabase, attemptId, index, initialIndex, reviewing });

  const qid = questionIds[index];
  const q = questions[qid];
  const saved = answers[qid];
  const result = results[qid] ?? null;
  const selected = live ? (saved?.selected ?? []) : (drafts[qid] ?? saved?.selected ?? []);
  const locked = reviewing || result !== null;
  const required = q?.answer_count ?? 1;
  const groups = q ? parseGroups(q.options) : null;
  const page = gridPage ?? Math.floor(index / GRID_PAGE_SIZE);
  const noteReady = stateLoaded && (!noted.has(qid) || notes[qid] !== undefined);
  const { answeredCount, correctCount, unansweredAt, incompleteAt, flaggedAt } = examProgress({
    questionIds,
    answers,
    answerCounts: Object.fromEntries(Object.entries(questions).map(([id, x]) => [id, x.answer_count])),
    flagged,
    live,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("get_attempt_state", { p_attempt_id: attemptId });
      if (cancelled) return;
      if (error || !data) {
        setError(error?.message ?? "Failed to load progress");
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
  }, [supabase, attemptId]);

  useEffect(() => {
    const ids = questionIds.slice(Math.max(0, index - 1), index + 5).filter((id) => !questions[id]);
    if (ids.length === 0) return;
    supabase
      .from("questions")
      .select(QUESTION_COLUMNS)
      .in("id", ids)
      .then(({ data, error }) => {
        if (error) return setError(error.message);
        setQuestions((prev) => ({ ...prev, ...Object.fromEntries((data as Question[]).map((x) => [x.id, x])) }));
      });
  }, [supabase, questionIds, index, questions]);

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
          if (error) return setError(error.message);
          setQuestions((prev) => ({ ...prev, ...Object.fromEntries((data as Question[]).map((x) => [x.id, x])) }));
        });
    }
  }, [supabase, live, stateLoaded, answers, questions]);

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
        if (error) return setError(error.message);
        setNotes((prev) => ({ ...prev, ...Object.fromEntries((data ?? []).map((n) => [n.question_id, n.content as string])) }));
      });
  }, [supabase, questionIds, index, stateLoaded, noted, notes]);

  useEffect(() => {
    supabase.rpc("my_reported_question_ids").then(({ data }) => {
      if (Array.isArray(data)) setReported(new Set(data as string[]));
    });
  }, [supabase]);

  useEffect(() => {
    if (!saved || saved.isCorrect === null || drafts[qid] !== undefined || results[qid]) return;
    supabase.rpc("reveal_answer", { p_attempt_id: attemptId, p_question_id: qid }).then(({ data, error }) => {
      if (error || !data?.[0]) return;
      setResults((prev) => ({ ...prev, [qid]: { ...data[0], isCorrect: saved.isCorrect === true } }));
    });
  }, [supabase, attemptId, qid, saved, drafts, results]);

  /** `to` is a position, or a function of the current one: two quick key presses must move two questions, not one. */
  const show = useCallback(
    (to: (current: number) => number) => {
      const move = () => {
        setIndex((current) => Math.min(Math.max(to(current), 0), total - 1));
        setGridPage(null);
      };
      // In a transition, so the shell's <ViewTransition> cross-fades one question into the next. Not in the sheet view: a
      // spreadsheet does not fade, and the transition would paint the app's navigation over it.
      if (sheet) move();
      else startTransition(move);
      setGridOpen(false);
      window.scrollTo({ top: 0 });
    },
    [total, sheet],
  );
  const go = useCallback((i: number) => show(() => i), [show]);
  const step = useCallback((by: number) => show((current) => current + by), [show]);

  function persist(selectedNow: string[]) {
    setAnswers((prev) => ({ ...prev, [qid]: { selected: selectedNow, isCorrect: null } }));
    queue.enqueue(qid, selectedNow);
  }

  /** `force` is for the deadline: whatever could not be saved by then is lost either way. */
  async function submit(force = false) {
    if (submittingNow.current) return;
    submittingNow.current = true;
    setSubmitting(true);
    await queue.flush();
    if (!force && queue.pending() > 0) {
      setError("Some answers are not saved yet. Check your connection, wait for “Saved”, then submit again.");
      submittingNow.current = false;
      setSubmitting(false);
      return;
    }
    const { error } = await supabase.rpc("submit_attempt", { p_attempt_id: attemptId });
    if (error) {
      setError(error.message);
      submittingNow.current = false;
      setSubmitting(false);
      return;
    }
    router.push(`/attempts/${attemptId}/result`);
  }

  const remaining = useExamClock({ live, deadlineAt, serverNow, onTimeUp: () => void submit(true) });
  const durationSec = deadlineAt && startedAt ? (Date.parse(deadlineAt) - Date.parse(startedAt)) / 1000 : null;
  const { perQuestion, pace } = examPace({ remaining: live ? remaining : null, durationSec, answeredCount, total });

  function toggleStrike(l: string) {
    if (locked || !qid) return;
    strikes.toggle(qid, l);
  }

  function toggle(i: number) {
    if (locked || !q || groups || i >= q.options.length) return;
    const l = letter(i);
    if (strikes.struck[qid]?.includes(l)) toggleStrike(l);
    if (live) {
      const cur = answers[qid]?.selected ?? [];
      const next = required === 1 ? [l] : cur.includes(l) ? cur.filter((x) => x !== l) : cur.length >= required ? cur : [...cur, l];
      if (next !== cur) persist(next);
      return;
    }
    setDrafts((prev) => {
      const cur = prev[qid] ?? saved?.selected ?? [];
      if (required === 1) return { ...prev, [qid]: [l] };
      if (cur.includes(l)) return { ...prev, [qid]: cur.filter((x) => x !== l) };
      return cur.length >= required ? prev : { ...prev, [qid]: [...cur, l] };
    });
  }

  function pickRow(rowId: string, choice: string) {
    if (locked || !q || !groups) return;
    const next = [...selected.filter((a) => !a.startsWith(`group${rowId}:`)), groupAnswer(rowId, choice)];
    if (live) persist(next);
    else setDrafts((prev) => ({ ...prev, [qid]: next }));
  }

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
    setError(null);
    const { data, error } = await supabase.rpc("check_answer", { p_attempt_id: attemptId, p_question_id: qid, p_selected: picked });
    setChecking(false);
    const r = data?.[0];
    if (error || !r) return setError(error?.message ?? "Could not check answer");
    scrollToResult.current = true;
    setResults((prev) => ({ ...prev, [qid]: { isCorrect: r.is_correct, correct_answers: r.correct_answers, explanation: r.explanation } }));
    setAnswers((prev) => ({ ...prev, [qid]: { selected: picked, isCorrect: r.is_correct } }));
  }

  async function check() {
    if (selected.length !== required) return;
    await grade(selected);
  }

  async function showAnswer() {
    setDrafts((prev) => ({ ...prev, [qid]: [] })); // what was ticked is not the answer given
    await grade([]);
  }

  // Practice only: ask first when questions are still unchecked.
  function finishRequest() {
    if (total - answeredCount > 0) setConfirmOpen(true);
    else void submit();
  }

  function retry() {
    setResults((prev) => {
      const n = { ...prev };
      delete n[qid];
      return n;
    });
    setDrafts((prev) => ({ ...prev, [qid]: [] }));
  }

  async function toggleBookmark() {
    const on = bookmarks.has(qid);
    const flip = (prev: Set<string>, add: boolean) => {
      const n = new Set(prev);
      if (add) n.add(qid);
      else n.delete(qid);
      return n;
    };
    setBookmarks((prev) => flip(prev, !on));
    const { error } = on ? await supabase.from("question_bookmarks").delete().eq("question_id", qid) : await supabase.from("question_bookmarks").insert({ question_id: qid });
    if (error) {
      setError(error.message);
      setBookmarks((prev) => flip(prev, on));
    }
  }

  async function sendReport(category: ReportCategory, message: string): Promise<string | null> {
    const id = qid;
    const { error } = await supabase.rpc("report_question", { p_question_id: id, p_category: category, p_message: message, p_attempt_id: attemptId });
    if (error) return reportError(error);
    setReported((prev) => new Set(prev).add(id));
    toast("Thanks, your report was sent.", "success");
    return null;
  }

  /** Writes are chained so they cannot arrive out of order. */
  function toggleFlag() {
    if (!live) return;
    const next = new Set(flagged);
    if (!next.delete(qid)) next.add(qid);
    setFlagged(next);
    const list = questionIds.filter((id) => next.has(id));
    flagChain.current = flagChain.current.then(async () => {
      const { error } = await supabase.from("attempts").update({ flagged: list }).eq("id", attemptId);
      if (error) setError(`Could not save the flag: ${error.message}`);
    });
  }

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

  /** Remembered in a cookie, not in local storage: the server must know, so that a reload does not show the app first. */
  function showSheet(on: boolean) {
    setSheetOn(on);
    document.cookie = `${SHEET_COOKIE}=${on ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
    if (on) setFocusMode(false);
  }

  // A–F (or 1–6) choose, Enter check / next, ← → navigate, Shift+F focus mode (plain F already chooses option F).
  useExamKeys((e) => {
    const t = e.target;
    // Before the check for typing: the switch has to work from anywhere, at once.
    if (practicing && e.ctrlKey && e.code === "Backquote") {
      e.preventDefault();
      showSheet(!sheetOn);
      return;
    }
    if ((t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    // In the sheet view Shift + a letter strikes that option through (there is no focus mode there).
    if (sheet && e.shiftKey && k.length === 1 && k >= "a" && k <= "f") {
      if (!groups && q && k.charCodeAt(0) - 97 < q.options.length) toggleStrike(letter(k.charCodeAt(0) - 97));
    } else if (k === "f" && e.shiftKey) toggleFocusMode();
    else if (k === "escape") setFocusMode(false);
    else if (k === "arrowright") step(1);
    else if (k === "arrowleft") step(-1);
    else if (k === "enter") {
      e.preventDefault();
      if (locked) {
        if (sheet && index >= total - 1) setSheetTab("summary"); // finishing would leave the sheet for the results page
        else if (practicing && index >= total - 1) finishRequest();
        else step(1);
      } else void check();
    } else if (k.length === 1 && k >= "a" && k <= "f") toggle(k.charCodeAt(0) - 97);
    else if (k.length === 1 && k >= "1" && k <= "6") toggle(Number(k) - 1);
  });

  const actionBar = (
    <ActionBar
      first={index === 0}
      last={index >= total - 1}
      mode={live || reviewing ? "plain" : locked ? "retry" : "check"}
      canCheck={!!q && selected.length === required}
      checking={checking}
      finishing={submitting}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
      onCheck={check}
      onRetry={retry}
      onFinish={practicing && index >= total - 1 ? finishRequest : undefined}
      onGrid={() => setGridOpen(true)}
    />
  );

  // Practice picks are held as drafts until "Check answer"; show them in the grid as "selected".
  const gridAnswers: Record<string, AnswerState> = { ...answers };
  for (const [id, picked] of Object.entries(drafts)) {
    if (picked.length > 0 && gridAnswers[id]?.isCorrect == null) gridAnswers[id] = { selected: picked, isCorrect: null };
  }
  const grid = <QuestionGrid questionIds={questionIds} index={index} page={page} answers={gridAnswers} bookmarks={bookmarks} flagged={live ? flagged : undefined} noted={noted} onPage={setGridPage} onGo={go} />;
  const correctText = result ? (groups ? describeAnswers(result.correct_answers) : result.correct_answers.join(", ")) : "";

  if (sheet) {
    return (
      <SheetView
        index={index}
        total={total}
        question={q}
        questionIds={questionIds}
        answers={answers}
        selected={selected}
        result={result}
        checking={checking}
        answeredCount={answeredCount}
        correctCount={correctCount}
        error={error}
        struck={strikes.struck[qid] ?? []}
        onStrike={toggleStrike}
        note={{ questionId: qid, initial: notes[qid] ?? "", loaded: noteReady, onSaved: onNoteSaved, persist: persistNote }}
        onToggle={toggle}
        onPickRow={pickRow}
        onCheck={() => void check()}
        onShowAnswer={() => void showAnswer()}
        onRetry={retry}
        onStep={step}
        onGo={(i) => {
          go(i);
          setSheetTab("data");
        }}
        onClose={() => showSheet(false)}
        tab={sheetTab}
        onTab={setSheetTab}
      />
    );
  }

  return (
    <div className="pb-24 xl:pb-0" style={{ "--exam-scale": text.scale } as React.CSSProperties}>
      {/* The page has no visible title of its own (the header row is the breadcrumb): name it for screen readers. */}
      <h1 className="sr-only">{reviewing ? `Review: ${examTitle}` : live ? `Mock exam: ${examTitle}` : `Practice: ${examTitle}`}</h1>
      {/* The question (up to 56rem, 60rem from 2xl) and the 320px navigator form one block, centred in the area right of the rail.
          Below xl there is no navigator: the question alone is centred, up to 56rem. */}
      <div className="xl:grid xl:grid-cols-[minmax(0,56rem)_320px] xl:items-start xl:justify-center xl:gap-8 2xl:grid-cols-[minmax(0,60rem)_320px]">
        <div className="mx-auto w-full max-w-4xl space-y-4 xl:max-w-none">
          <ExamTopRow
            attemptId={attemptId}
            examCode={examCode}
            examTitle={examTitle}
            reviewing={reviewing}
            kind={reviewing ? "Review" : live ? "Mock exam" : "Practice"}
            practice={practicing ? { checked: answeredCount, correct: correctCount, total } : undefined}
            text={text}
            onFinish={practicing ? finishRequest : undefined}
            finishing={submitting}
            onSheet={practicing ? () => showSheet(true) : undefined}
          />

          {live && <TimerBar remaining={remaining} answered={answeredCount} total={total} perQuestion={perQuestion} pace={pace} saveState={queue.saveState} submitting={submitting} onReview={() => setConfirmOpen(true)} />}

          <article id="question-article" className="rounded-2xl border border-border bg-surface p-3 shadow-sm sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3 border-b border-border-subtle pb-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3">
                  <p className="text-meta font-medium text-fg-muted tabular-nums">
                    Question {index + 1} of {total}
                    {q && <span className="font-normal"> · #{q.number}</span>}
                  </p>
                  <QuestionHighlights key={qid} questionId={qid} containerId="question-article" />
                </div>
                {groups ? (
                  <Badge tone={selected.length === required ? "success" : "warning"}>
                    {required === 1 ? "Choose one" : selected.length === 0 ? `Answer all ${required} rows` : `${selected.length} of ${required} rows answered`}
                  </Badge>
                ) : (
                  required > 1 && <Badge tone={selected.length === required ? "success" : "warning"}>{selected.length === 0 ? `Select ${required} answers` : `${selected.length} of ${required} selected`}</Badge>
                )}
              </div>
              <QuestionTools
                flag={live ? { on: flagged.has(qid), toggle: toggleFlag } : undefined}
                bookmarked={bookmarks.has(qid)}
                reported={reported.has(qid)}
                canReport={!!q}
                onBookmark={toggleBookmark}
                onReport={() => setReportOpen(true)}
              />
            </header>

            {isAdmin && q && (
              <p className="-mt-1 text-label text-fg-muted">
                Administrator:{" "}
                <Link href={`/admin/questions/${qid}`} target="_blank" rel="noopener noreferrer" className="font-medium text-fg underline underline-offset-4 hover:text-fg-muted">
                  Edit this question
                </Link>{" "}
                (opens in a new tab; reload here to see the change)
              </p>
            )}

            {!q ? (
              <div className="space-y-3" aria-busy="true" aria-label="Loading question">
                <Skeleton className="h-5 w-11/12" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-14 rounded-lg" />
                <Skeleton className="h-14 rounded-lg" />
              </div>
            ) : (
              <>
                <div data-hl-region="q">
                  <Markdown className={`prose-base leading-relaxed text-fg ${FS_BASE} ${FS_LG}`}>{q.question_text}</Markdown>
                </div>
                {groups ? (
                  <GroupedRows groups={groups} selected={selected} correct={result?.correct_answers ?? null} locked={locked} onPick={pickRow} />
                ) : (
                  <OptionList options={q.options} required={required} selected={selected} correct={result?.correct_answers ?? null} struck={strikes.struck[qid] ?? []} locked={locked} onToggle={toggle} onStrike={toggleStrike} />
                )}
                {practicing && !locked && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="text-label text-fg-muted" aria-live="polite">
                      {selected.length === required
                        ? ""
                        : groups
                          ? `Answer every row to check (${selected.length} of ${required} done).`
                          : required > 1
                            ? `Select ${required - selected.length} more answer${required - selected.length === 1 ? "" : "s"} to check.`
                            : "Choose an answer to check it."}
                    </p>
                    <button
                      type="button"
                      onClick={showAnswer}
                      disabled={!q || checking}
                      className="inline-flex min-h-10 items-center text-meta font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline disabled:opacity-50"
                    >
                      I don&apos;t know · show the answer
                    </button>
                  </div>
                )}
              </>
            )}

            {result && (
              <section ref={resultRef} aria-live="polite" className="mt-4 scroll-mb-24 space-y-2 rounded-lg border border-border bg-surface-2 p-3 sm:p-4">
                <p className={`flex items-center gap-2 text-card font-semibold ${result.isCorrect ? "text-success-fg" : "text-danger-fg"}`}>
                  {result.isCorrect ? <IconCheck className="size-5" /> : <IconX className="size-5" />}
                  {result.isCorrect ? "Correct" : selected.length === 0 ? `Not answered. Correct answer: ${correctText}` : `Incorrect. Correct answer: ${correctText}`}
                </p>
                {result.explanation && (
                  <div data-hl-region="e">
                    <Explanation key={qid} className={`prose-base ${FS_BASE}`}>
                      {result.explanation}
                    </Explanation>
                  </div>
                )}
              </section>
            )}
          </article>

          {/* A wide screen: the buttons stay at the bottom of the window while a long question or explanation scrolls. */}
          <div className="sticky bottom-3 z-10 hidden rounded-2xl border border-border bg-surface/95 p-3 shadow-lg shadow-black/5 backdrop-blur xl:block">{actionBar}</div>

          <NoteEditor key={`${qid}:${noteReady}`} questionId={qid} initial={notes[qid] ?? ""} loaded={noteReady} onSaved={onNoteSaved} persist={persistNote} />
          <p className="hidden text-label text-fg-muted xl:block">Shortcuts: A–F choose an answer · Enter check / next · ← → navigate · Shift+F focus mode · select words, then H to highlight</p>
        </div>

        <aside className="hidden xl:sticky xl:top-4 xl:block" aria-label="Question navigator">
          {grid}
        </aside>
      </div>

      <div data-focus-bar className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur sm:p-3 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:left-56 xl:hidden">
        <div className="mx-auto max-w-4xl">{actionBar}</div>
      </div>

      <SubmitDialog
        open={confirmOpen}
        practicing={practicing}
        total={total}
        answeredCount={answeredCount}
        unansweredAt={unansweredAt}
        incompleteAt={incompleteAt}
        flaggedAt={flaggedAt}
        onClose={() => setConfirmOpen(false)}
        onGo={go}
        onSubmit={() => void submit()}
      />

      <Dialog open={gridOpen} onClose={() => setGridOpen(false)} label="Question list" variant="bottom">
        <div className="p-3">
          <div className="mb-1 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setGridOpen(false)}>
              Close
            </Button>
          </div>
          {grid}
        </div>
      </Dialog>

      <ReportDialog key={qid} open={reportOpen} onClose={() => setReportOpen(false)} onSubmit={sendReport} canReportSolution={!live} alreadyReported={reported.has(qid)} />
    </div>
  );
}
