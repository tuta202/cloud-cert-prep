"use client";

import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { groupAnswer, parseGroups } from "@/lib/grouped";
import { useTextScale } from "@/lib/reading-scale";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { letter, type AnswerState } from "@/types/db";
import { examPace, examProgress } from "@/lib/exam-progress";
import { setFocusMode, toggleFocusMode } from "@/lib/use-focus-mode";
import { GRID_PAGE_SIZE, QuestionGrid } from "./question-grid";
import { NoteEditor } from "./note-editor";
import { ReportDialog } from "./report-dialog";
import { ActionBar, ExamTopRow, TimerBar } from "./exam-bars";
import { QuestionCard } from "./question-card";
import { SubmitDialog } from "./submit-dialog";
import { useAnswerQueue } from "./use-answer-queue";
import { useAttemptData } from "./use-attempt-data";
import { useChecking } from "./use-checking";
import { useExamClock } from "./use-exam-clock";
import { useExamKeys } from "./use-exam-keys";
import { useMarks } from "./use-marks";
import { useSavedPosition } from "./use-saved-position";
import { useStruckOptions } from "./use-struck-options";
import { useSubmitAttempt } from "./use-submit-attempt";
import { SheetView } from "./sheet/sheet-view";
import { SHEET_COOKIE } from "./sheet/preference";
import { SHEET_BOOT_CLASS, SHEET_CLASS } from "./sheet/boot";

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
  const { toast } = useToast();
  const reviewing = status !== "in_progress";
  const live = mode !== "practice" && !reviewing; // taking a timed exam right now
  const practicing = !live && !reviewing;
  const total = questionIds.length;

  const [index, setIndex] = useState(initialIndex);
  const [gridPage, setGridPage] = useState<number | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (error) toast(error, "danger");
  }, [error, toast]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOn, setSheetOn] = useState(initialSheet);
  const [sheetTab, setSheetTab] = useState<"data" | "summary">("data");
  const sheet = practicing && sheetOn;
  // The session is on screen: the cover put up before the first paint of a reload comes off (see sheet/boot.ts).
  useEffect(() => {
    document.documentElement.classList.remove(SHEET_BOOT_CLASS, ...(sheet ? [] : [SHEET_CLASS]));
  }, [sheet]);
  const text = useTextScale();
  const strikes = useStruckOptions(attemptId);
  const queue = useAnswerQueue({ supabase, attemptId, live, onError: setError });
  useSavedPosition({ supabase, attemptId, index, initialIndex, reviewing });

  const qid = questionIds[index];
  const data = useAttemptData({ supabase, attemptId, questionIds, index, live, onError: setError });
  const { questions, answers, setAnswers, bookmarks, reported, noted, notes, onNoteSaved, persistNote } = data;
  const marks = useMarks({ supabase, attemptId, questionIds, qid, live, initialFlagged, bookmarks, setBookmarks: data.setBookmarks, setReported: data.setReported, onError: setError });
  const { flagged } = marks;
  const q = questions[qid];
  const saved = answers[qid];
  const { drafts, setDrafts, result, locked, checking, resultRef, grade, showAnswer, retry } = useChecking({ supabase, attemptId, qid, q, saved, reviewing, setAnswers, onError: setError });
  const selected = live ? (saved?.selected ?? []) : (drafts[qid] ?? saved?.selected ?? []);
  const required = q?.answer_count ?? 1;
  const groups = q ? parseGroups(q.options) : null;
  const page = gridPage ?? Math.floor(index / GRID_PAGE_SIZE);
  const noteReady = data.stateLoaded && (!noted.has(qid) || notes[qid] !== undefined);
  const { answeredCount, correctCount, unansweredAt, incompleteAt, flaggedAt } = examProgress({
    questionIds,
    answers,
    answerCounts: Object.fromEntries(Object.entries(questions).map(([id, x]) => [id, x.answer_count])),
    flagged,
    live,
  });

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

  const { submitting, submit } = useSubmitAttempt({ supabase, attemptId, queue, onError: setError });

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

  async function check() {
    if (selected.length !== required) return;
    await grade(selected);
  }

  // Practice only: ask first when questions are still unchecked.
  function finishRequest() {
    if (total - answeredCount > 0) setConfirmOpen(true);
    else void submit();
  }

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

          <QuestionCard
            index={index}
            total={total}
            qid={qid}
            q={q}
            selected={selected}
            result={result}
            locked={locked}
            checking={checking}
            practicing={practicing}
            isAdmin={isAdmin}
            struck={strikes.struck[qid] ?? []}
            flag={live ? { on: flagged.has(qid), toggle: marks.toggleFlag } : undefined}
            bookmarked={bookmarks.has(qid)}
            reported={reported.has(qid)}
            resultRef={resultRef}
            onBookmark={marks.toggleBookmark}
            onReport={() => setReportOpen(true)}
            onToggle={toggle}
            onPickRow={pickRow}
            onStrike={toggleStrike}
            onShowAnswer={showAnswer}
          />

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

      <ReportDialog key={qid} open={reportOpen} onClose={() => setReportOpen(false)} onSubmit={marks.sendReport} canReportSolution={!live} alreadyReported={reported.has(qid)} />
    </div>
  );
}
