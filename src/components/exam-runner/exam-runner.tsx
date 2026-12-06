"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Markdown } from "@/components/markdown";
import { describeAnswers, groupAnswer, parseGroups, valueOfRow } from "@/lib/grouped";
import { useTextScale } from "@/lib/reading-scale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconAlert, IconArrowLeft, IconArrowRight, IconBookmark, IconCheck, IconChevronRight, IconClock, IconFlag, IconGrid, IconStrike, IconX } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { QUESTION_COLUMNS, letter, type AnswerState, type Question, type Reveal } from "@/types/db";
import { GRID_PAGE_SIZE, QuestionGrid } from "./question-grid";
import { NoteEditor } from "./note-editor";
import { Explanation } from "./explanation";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { ReportDialog } from "./report-dialog";
import { reportError, type ReportCategory } from "@/lib/reports";
import { TextSizeControl } from "./text-size-control";
import { FocusButton } from "./focus-button";
import { setFocusMode, toggleFocusMode } from "@/lib/use-focus-mode";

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
  /** Administrators get a link to edit the question on screen. */
  isAdmin?: boolean;
};

// Reading size: --exam-scale is set on the runner; these full class names must stay literal so Tailwind finds them.
const FS_BASE = "[font-size:calc(1rem*var(--exam-scale,1))]";
const FS_LG = "sm:[font-size:calc(1.125rem*var(--exam-scale,1))]";
const FS_META = "[font-size:calc(0.875rem*var(--exam-scale,1))]";
/** Minutes-left warnings (seconds). */
const WARN_AT = [600, 300, 60];

function clock(sec: number) {
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = sec % 60;
  const mm = String(m).padStart(2, "0"),
    ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function JumpList({ title, positions, onPick }: { title: string; positions: number[]; onPick: (position: number) => void }) {
  return (
    <section className="space-y-2">
      <h3 className="text-meta font-semibold">
        {title} <span className="font-normal text-fg-muted tabular-nums">({positions.length})</span>
      </h3>
      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {positions.map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Go to question ${i + 1}`}
            className="h-10 min-w-10 rounded-lg border border-border bg-surface px-2 text-meta font-medium tabular-nums transition-colors hover:border-fg-subtle hover:bg-surface-2"
          >
            {i + 1}
          </button>
        ))}
      </div>
    </section>
  );
}

export function ExamRunner({ attemptId, examCode, examTitle, questionIds, initialIndex, initialFlagged, mode, status, deadlineAt, startedAt, serverNow, isAdmin = false }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { toast } = useToast();
  const reviewing = status !== "in_progress";
  const live = mode !== "practice" && !reviewing; // taking a timed exam right now
  const total = questionIds.length;

  const [index, setIndex] = useState(initialIndex);
  const [gridPage, setGridPage] = useState<number | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [questions, setQuestions] = useState<Record<string, Question>>({});
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  // Questions this person has an open report on, and whether the report dialog is showing.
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
  const [remaining, setRemaining] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Live-exam answers waiting to be saved (the latest pick per question). A failed save is retried: weak signal, offline.
  const unsaved = useRef(new Map<string, string[]>());
  const flushing = useRef<Promise<void> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryDelay = useRef(1500);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const [saveState, setSaveState] = useState<"saved" | "saving" | "retrying">("saved");
  const announced = useRef<Set<number> | null>(null);
  const { scale, canSmaller, canLarger, smaller, larger } = useTextScale();
  // Options the person crossed out, per question (kept in this browser for the attempt).
  const [struck, setStruck] = useState<Record<string, string[]>>({});
  const strikeKey = `examStrike:${attemptId}`;
  const scrollToResult = useRef(false);
  const resultRef = useRef<HTMLElement>(null);
  const submitting_ = useRef(false);

  const qid = questionIds[index];
  const q = questions[qid];
  const saved = answers[qid];
  const result = results[qid] ?? null;
  const selected = live ? (saved?.selected ?? []) : (drafts[qid] ?? saved?.selected ?? []);
  const locked = reviewing || result !== null;
  const required = q?.answer_count ?? 1;
  // HOTSPOT / DRAG DROP style: one row per statement, each with its own choices (see src/lib/grouped.ts).
  const groups = q ? parseGroups(q.options) : null;
  const answeredCount = Object.values(answers).filter((a) => a.isCorrect !== null || (live && a.selected.length > 0)).length;
  const correctCount = Object.values(answers).filter((a) => a.isCorrect === true).length;
  // Bookmarks belong to the user and the question, in every mode (they are also the "Bookmarked" practice pool).
  const bookmarkCount = bookmarks.size;
  const page = gridPage ?? Math.floor(index / GRID_PAGE_SIZE);
  // Review-before-submit lists (timed exam): positions in exam order.
  const unansweredAt = questionIds.flatMap((id, i) => ((answers[id]?.selected.length ?? 0) > 0 ? [] : [i]));
  // Started but not finished (e.g. 1 of 2 picks, or 1 of 3 rows): graded wrong, so worth a second look.
  const incompleteAt = questionIds.flatMap((id, i) => {
    const picked = answers[id]?.selected.length ?? 0;
    const need = questions[id]?.answer_count;
    return picked > 0 && need !== undefined && picked < need ? [i] : [];
  });
  const flaggedAt = questionIds.flatMap((id, i) => (flagged.has(id) ? [i] : []));
  // Timed exam pace: time left per unanswered question, and whether the answered share keeps up with the time used.
  const durationSec = deadlineAt && startedAt ? (Date.parse(deadlineAt) - Date.parse(startedAt)) / 1000 : null;
  const leftToDo = Math.max(0, total - answeredCount);
  const perQuestion = live && remaining !== null && leftToDo > 0 ? Math.floor(remaining / leftToDo) : null;
  const pace: "ahead" | "on" | "behind" | null =
    live && remaining !== null && durationSec
      ? (() => {
          const used = 1 - remaining / durationSec;
          const done = answeredCount / total;
          return done >= used + 0.03 ? "ahead" : done >= used - 0.07 ? "on" : "behind";
        })()
      : null;
  const noteReady = stateLoaded && (!noted.has(qid) || notes[qid] !== undefined);

  // Initial load: this attempt's answers plus its bookmarks and notes, in a single call.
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
        notes: (string | { question_id: string; content: string })[]; // ids only; older servers also sent the text
      };
      setAnswers(Object.fromEntries(st.answers.map((a) => [a.question_id, { selected: a.selected, isCorrect: a.is_correct }])));
      setBookmarks(new Set(st.bookmarks));
      setNoted(new Set(st.notes.map((n) => (typeof n === "string" ? n : n.question_id))));
      setNotes(Object.fromEntries(st.notes.filter((n) => typeof n !== "string").map((n) => [n.question_id, n.content])));
      setStateLoaded(true);
      try {
        const raw = window.localStorage.getItem(strikeKey);
        if (raw) setStruck(JSON.parse(raw) as Record<string, string[]>);
      } catch {
        /* storage unavailable or damaged: start without crossed-out options */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, attemptId, strikeKey]);

  // Load the current question plus a window around it.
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

  // Which questions already have an open report from this person (one small request when the session opens).
  useEffect(() => {
    supabase.rpc("my_reported_question_ids").then(({ data }) => {
      if (Array.isArray(data)) setReported(new Set(data as string[]));
    });
  }, [supabase]);

  // Re-show the solution for questions that were already checked.
  useEffect(() => {
    if (!saved || saved.isCorrect === null || drafts[qid] !== undefined || results[qid]) return;
    supabase.rpc("reveal_answer", { p_attempt_id: attemptId, p_question_id: qid }).then(({ data, error }) => {
      if (error || !data?.[0]) return;
      setResults((prev) => ({ ...prev, [qid]: { ...data[0], isCorrect: saved.isCorrect === true } }));
    });
  }, [supabase, attemptId, qid, saved, drafts, results]);

  // Remember where the user stopped. Writes are throttled (one per few seconds, plus one when leaving or hiding
  // the tab) instead of one per question, which would be hundreds of writes in a long session.
  const indexRef = useRef(index);
  const savedIndex = useRef(initialIndex);
  const positionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushPosition = useCallback(() => {
    if (positionTimer.current) clearTimeout(positionTimer.current);
    positionTimer.current = null;
    if (reviewing || indexRef.current === savedIndex.current) return;
    savedIndex.current = indexRef.current;
    // The query builder only sends the request when awaited or .then() is called, so `void` alone would do nothing.
    supabase.from("attempts").update({ current_index: indexRef.current }).eq("id", attemptId).then(({ error }) => {
      if (error) savedIndex.current = -1; // retry on the next flush
    });
  }, [supabase, attemptId, reviewing]);

  useEffect(() => {
    indexRef.current = index;
    if (!positionTimer.current) positionTimer.current = setTimeout(flushPosition, 8000);
  }, [index, flushPosition]);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flushPosition();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushPosition);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushPosition);
      flushPosition();
    };
  }, [flushPosition]);

  const go = useCallback(
    (i: number) => {
      setIndex(Math.min(Math.max(i, 0), total - 1));
      setGridPage(null);
      setGridOpen(false);
      window.scrollTo({ top: 0 });
    },
    [total],
  );

  /** Send queued live-exam answers to the server one by one. Transient failures are retried with a growing delay. */
  const flushUnsaved = useCallback((): Promise<void> => {
    if (flushing.current) return flushing.current;
    const run = async () => {
      while (unsaved.current.size > 0) {
        const [id, sel] = unsaved.current.entries().next().value as [string, string[]];
        setSaveState("saving");
        const { error } = await supabase.rpc("save_answer", { p_attempt_id: attemptId, p_question_id: id, p_selected: sel });
        if (error) {
          if (!error.code || /fetch|network|timeout|load failed/i.test(error.message)) {
            setSaveState("retrying");
            retryTimer.current = setTimeout(() => {
              retryTimer.current = null;
              void flushRef.current();
            }, retryDelay.current);
            retryDelay.current = Math.min(retryDelay.current * 2, 15000);
            return;
          }
          unsaved.current.delete(id); // the server refused it (for example time is up): retrying cannot help
          setError(`Could not save your answer: ${error.message}`);
          continue;
        }
        retryDelay.current = 1500;
        if (unsaved.current.get(id) === sel) unsaved.current.delete(id); // a newer pick stays queued
      }
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      setSaveState("saved");
    };
    const p = run().finally(() => {
      flushing.current = null;
      if (unsaved.current.size > 0 && !retryTimer.current) void flushRef.current();
    });
    flushing.current = p;
    return p;
  }, [supabase, attemptId]);
  useEffect(() => {
    flushRef.current = flushUnsaved;
  });

  /** Live exam: remember the pick at once and save it in the background. */
  function persist(selectedNow: string[]) {
    const id = qid;
    setAnswers((prev) => ({ ...prev, [id]: { selected: selectedNow, isCorrect: null } }));
    unsaved.current.set(id, selectedNow);
    void flushUnsaved();
  }

  // Timed exam: retry as soon as the connection or the tab is back.
  useEffect(() => {
    if (!live) return;
    const retryNow = () => {
      if (unsaved.current.size === 0) return;
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      void flushRef.current();
    };
    const onVisible = () => document.visibilityState === "visible" && retryNow();
    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", retryNow);
      document.removeEventListener("visibilitychange", onVisible);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [live]);

  // Leaving (closing the tab, or a link inside the app) with answers that are not saved yet would lose them: ask first. The queue is a ref, so it is asked when leaving.
  useLeaveWarning(live ? () => unsaved.current.size > 0 : false, "Some answers are not saved yet. If you leave now they are lost. Leave anyway?");

  /** `force` is for the deadline: whatever could not be saved by then is lost either way. */
  async function submit(force = false) {
    if (submitting_.current) return;
    submitting_.current = true;
    setSubmitting(true);
    await flushUnsaved();
    if (!force && unsaved.current.size > 0) {
      setError("Some answers are not saved yet. Check your connection, wait for “Saved”, then submit again.");
      submitting_.current = false;
      setSubmitting(false);
      return;
    }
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
  useEffect(() => {
    submitRef.current = submit;
  });

  // Countdown from the server deadline, corrected for clock skew between server and browser.
  useEffect(() => {
    if (!live || !deadlineAt) return;
    const offset = Date.parse(serverNow) - Date.now();
    const deadline = Date.parse(deadlineAt);
    const tick = () => {
      const r = Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
      setRemaining(r);
      // Say it once when 10, 5 and 1 minutes are left (the toast area is a live region, so screen readers hear it).
      if (announced.current === null) announced.current = new Set(WARN_AT.filter((t) => r <= t)); // already past on open: stay quiet
      else
        for (const t of WARN_AT) {
          if (r <= t && r > 0 && !announced.current.has(t)) {
            announced.current.add(t);
            toast(t === 60 ? "1 minute left." : `${t / 60} minutes left.`, t === 60 ? "danger" : "info");
          }
        }
      if (r === 0) void submitRef.current(true);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [live, deadlineAt, serverNow, toast]);

  function toggle(i: number) {
    if (locked || !q || groups || i >= q.options.length) return;
    const l = letter(i);
    if (struck[qid]?.includes(l)) toggleStrike(l);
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

  /** Grouped questions: choose the value of one row; the other rows keep their pick. */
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

  /** Cross an option out (or bring it back): a visual aid for working by elimination, never an answer. */
  function toggleStrike(l: string) {
    if (locked || !qid) return;
    const cur = struck[qid] ?? [];
    const next = { ...struck, [qid]: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] };
    setStruck(next);
    try {
      window.localStorage.setItem(strikeKey, JSON.stringify(next));
    } catch {
      /* the crossing-out still works for this visit */
    }
  }

  /** Grade `picked` on the server and show the solution. An empty pick is the "I don't know" case: it counts as wrong. */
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

  // Practice only: end the session and open its summary. Ask first when questions are still unchecked.
  const practicing = !live && !reviewing;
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
    setBookmarks((prev) => {
      const n = new Set(prev);
      if (on) n.delete(qid);
      else n.add(qid);
      return n;
    });
    const { error } = on
      ? await supabase.from("question_bookmarks").delete().eq("question_id", qid)
      : await supabase.from("question_bookmarks").insert({ question_id: qid });
    if (error) {
      setError(error.message);
      setBookmarks((prev) => {
        const n = new Set(prev);
        if (on) n.add(qid);
        else n.delete(qid);
        return n;
      });
    }
  }

  /** Send a report about the question on screen. Returns a message to show, or null when it was sent. */
  async function sendReport(category: ReportCategory, message: string): Promise<string | null> {
    const id = qid;
    const { error } = await supabase.rpc("report_question", { p_question_id: id, p_category: category, p_message: message, p_attempt_id: attemptId });
    if (error) return reportError(error);
    setReported((prev) => new Set(prev).add(id));
    toast("Thanks, your report was sent.", "success");
    return null;
  }

  /** Timed exam: flag or un-flag this question. Writes are chained so they cannot arrive out of order. */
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

  // Keyboard shortcuts (A–F choose, Enter check/next, ←/→ navigate). Handler kept fresh via ref.
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (e) => {
      const t = e.target;
      if ((t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // Shift+F: plain F already chooses option F.
      if (k === "f" && e.shiftKey) toggleFocusMode();
      else if (k === "escape") setFocusMode(false);
      else if (k === "arrowright") go(index + 1);
      else if (k === "arrowleft") go(index - 1);
      else if (k === "enter") {
        e.preventDefault();
        if (locked) {
          if (practicing && index >= total - 1) finishRequest();
          else go(index + 1);
        } else void check();
      } else if (k.length === 1 && k >= "a" && k <= "f") toggle(k.charCodeAt(0) - 97);
      else if (k.length === 1 && k >= "1" && k <= "6") toggle(Number(k) - 1);
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("keydown", h);
      setFocusMode(false); // leaving the exam screen always brings the navigation back
    };
  }, []);

  const actionBar = (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        size="lg"
        onClick={() => go(index - 1)}
        disabled={index === 0}
        aria-label="Previous question"
        className="w-11 shrink-0 px-0 sm:w-auto sm:px-5"
      >
        <IconArrowLeft className="size-4" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      {live || reviewing ? null : locked ? (
        <Button variant="secondary" size="lg" onClick={retry} className="min-w-0 flex-1 sm:flex-none">
          Retry
        </Button>
      ) : (
        <Button size="lg" onClick={check} disabled={!q || selected.length !== required || checking} className="min-w-0 flex-1 sm:flex-none">
          {checking ? "Checking…" : "Check answer"}
        </Button>
      )}
      {practicing && index >= total - 1 ? (
        <Button size="lg" onClick={finishRequest} disabled={submitting} className="shrink-0 px-4 sm:px-5">
          {submitting ? "Finishing…" : "Finish"}
          <IconCheck className="size-4" />
        </Button>
      ) : (
        <Button
          variant={locked || live ? "primary" : "secondary"}
          size="lg"
          onClick={() => go(index + 1)}
          disabled={index >= total - 1}
          className={live || reviewing ? "min-w-0 flex-1 sm:flex-none" : "shrink-0 px-4 sm:px-5"}
        >
          Next
          <IconArrowRight className="size-4" />
        </Button>
      )}
      <Button variant="secondary" size="lg" onClick={() => setGridOpen(true)} aria-label="Open question list" className="w-11 shrink-0 px-0! xl:hidden">
        <IconGrid />
      </Button>
    </div>
  );

  // Practice picks are held as drafts until "Check answer"; show them in the grid as "selected".
  const gridAnswers: Record<string, AnswerState> = { ...answers };
  for (const [id, picked] of Object.entries(drafts)) {
    if (picked.length > 0 && gridAnswers[id]?.isCorrect == null) gridAnswers[id] = { selected: picked, isCorrect: null };
  }

  const grid = (
    <QuestionGrid
      questionIds={questionIds}
      index={index}
      page={page}
      answers={gridAnswers}
      bookmarks={bookmarks}
      flagged={live ? flagged : undefined}
      noted={noted}
      onPage={setGridPage}
      onGo={go}
    />
  );

  const toggleBtn = "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-meta font-medium transition-colors duration-150";
  const toggleOn = "border-warning/50 bg-warning-subtle text-warning-fg";
  const toggleOff = "border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg";

  return (
    <div className="pb-24 xl:pb-0" style={{ "--exam-scale": scale } as React.CSSProperties}>
      {/* The page has no visible title of its own (the header row is the breadcrumb): name it for screen readers. */}
      <h1 className="sr-only">{reviewing ? `Review: ${examTitle}` : live ? `Mock exam: ${examTitle}` : `Practice: ${examTitle}`}</h1>
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start xl:gap-8">
        <div className="w-full max-w-3xl space-y-4 xl:max-w-none">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-meta">
            {reviewing ? (
              <Link href={`/attempts/${attemptId}/result`} className="inline-flex min-h-6 items-center gap-1.5 text-fg-muted transition-colors hover:text-fg">
                <IconArrowLeft className="size-4" />
                Back to results
              </Link>
            ) : (
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
                <Link href="/dashboard" className="inline-flex min-h-6 shrink-0 items-center text-fg-muted transition-colors hover:text-fg">Dashboard</Link>
                <IconChevronRight className="size-3.5 shrink-0 text-fg-subtle" />
                <Link href={`/exams/${examCode}`} className="inline-flex min-h-6 min-w-0 items-center truncate font-medium text-fg transition-colors hover:underline">{examTitle}</Link>
              </nav>
            )}
            <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
              <FocusButton />
              <TextSizeControl scale={scale} canSmaller={canSmaller} canLarger={canLarger} onSmaller={smaller} onLarger={larger} />
              <span className="text-fg-muted tabular-nums">
                {live
                  ? `${answeredCount}/${total} answered${bookmarkCount ? ` · ${bookmarkCount} bookmarked` : ""}`
                  : reviewing
                    ? "Review mode"
                    : `${answeredCount} checked · ${correctCount} correct`}
              </span>
              {practicing && (
                <Button variant="secondary" size="sm" onClick={finishRequest} disabled={submitting}>
                  Finish session
                </Button>
              )}
            </span>
          </div>

          {live && (
            <div className="sticky top-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 px-3 py-1.5 backdrop-blur sm:rounded-2xl sm:px-4 sm:py-2.5 lg:top-4">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <IconClock
                  className={`size-4 sm:size-5 ${remaining !== null && remaining <= 60 ? "text-danger-fg" : remaining !== null && remaining <= 600 ? "text-warning-fg" : "text-fg-muted"}`}
                />
                <div
                  role="timer"
                  aria-label="Time remaining"
                  className={`font-mono text-lg font-semibold tabular-nums sm:text-xl ${remaining !== null && remaining <= 60 ? "text-danger-fg" : remaining !== null && remaining <= 600 ? "text-warning-fg" : "text-fg"}`}
                >
                  {remaining === null ? "--:--" : clock(remaining)}
                </div>
                <span className="text-label tabular-nums text-fg-muted sm:hidden">
                  {answeredCount}/{total}
                </span>
                {perQuestion !== null && (
                  <span className="hidden text-label tabular-nums text-fg-muted md:inline">≈ {clock(perQuestion)} per question left</span>
                )}
                {pace && (
                  // Wrapped: Badge sets its own display, so `hidden` on the Badge itself would not hide it on phones.
                  <span className="hidden md:inline-flex">
                    <Badge tone={pace === "ahead" ? "success" : pace === "behind" ? "warning" : "neutral"}>
                      {pace === "ahead" ? "Ahead of pace" : pace === "behind" ? "Behind pace" : "On pace"}
                    </Badge>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <span
                  role="status"
                  className={`text-label ${saveState === "retrying" ? "font-medium text-danger-fg" : "text-fg-muted"}`}
                  title={saveState === "retrying" ? "Your answers are kept on this page and will be saved as soon as the connection is back." : undefined}
                >
                  {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : "Not saved · retrying"}
                </span>
                <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={submitting} aria-label="Review answers and submit the exam" className="sm:h-10 sm:px-4 sm:text-body">
                  {submitting ? (
                    "Submitting…"
                  ) : (
                    <>
                      <span className="sm:hidden">Review</span>
                      <span className="hidden sm:inline">Review &amp; submit</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          <article className="rounded-2xl border border-border bg-surface p-3 sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3 border-b border-border-subtle pb-3">
              <div className="space-y-1.5">
                <p className="text-meta font-medium text-fg-muted tabular-nums">
                  Question {index + 1} of {total}
                  {q && <span className="font-normal"> · #{q.number}</span>}
                </p>
                {groups ? (
                  <Badge tone={selected.length === required ? "success" : "warning"}>
                    {required === 1 ? "Choose one" : selected.length === 0 ? `Answer all ${required} rows` : `${selected.length} of ${required} rows answered`}
                  </Badge>
                ) : (
                  required > 1 && (
                    <Badge tone={selected.length === required ? "success" : "warning"}>
                      {selected.length === 0 ? `Select ${required} answers` : `${selected.length} of ${required} selected`}
                    </Badge>
                  )
                )}
              </div>
              <span className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {live && (
                <button
                  onClick={toggleFlag}
                  aria-pressed={flagged.has(qid)}
                  className={`${toggleBtn} ${flagged.has(qid) ? "border-danger/40 bg-danger-subtle text-danger-fg" : toggleOff}`}
                >
                  <IconFlag filled={flagged.has(qid)} className="size-4" />
                  <span className="hidden sm:inline">{flagged.has(qid) ? "Flagged" : "Flag for review"}</span>
                  <span className="sm:hidden">{flagged.has(qid) ? "Flagged" : "Flag"}</span>
                </button>
              )}
              <button
                onClick={toggleBookmark}
                aria-pressed={bookmarks.has(qid)}
                className={`${toggleBtn} ${bookmarks.has(qid) ? toggleOn : toggleOff}`}
              >
                <IconBookmark filled={bookmarks.has(qid)} className="size-4" />
                {bookmarks.has(qid) ? "Bookmarked" : "Bookmark"}
              </button>
              <button
                onClick={() => setReportOpen(true)}
                disabled={!q}
                aria-haspopup="dialog"
                aria-label={reported.has(qid) ? "You reported this question. Edit your report" : "Report a problem with this question"}
                title="Report a problem with this question"
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-meta font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 sm:w-auto sm:px-3 ${reported.has(qid) ? toggleOn : toggleOff}`}
              >
                <IconAlert className="size-4" />
                <span className="hidden sm:inline">{reported.has(qid) ? "Reported" : "Report"}</span>
              </button>
              </span>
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
                <Markdown className={`prose-base leading-relaxed text-fg ${FS_BASE} ${FS_LG}`}>{q.question_text}</Markdown>
                {groups ? (
                  <div role="group" aria-label="Answer each row" className="mt-4 space-y-2">
                    {groups.map((g) => {
                      const picked = valueOfRow(selected, g.id);
                      const right = result ? valueOfRow(result.correct_answers, g.id) : undefined;
                      const showPrompt = g.prompt !== "" && !/^blank\d*$/i.test(g.prompt);
                      return (
                        <div key={g.id} role="radiogroup" aria-label={`Row ${g.id}`} className="rounded-lg border border-border p-3">
                          {showPrompt && <Markdown className={`[&_p]:my-0 prose-p:leading-relaxed ${FS_BASE}`}>{g.prompt}</Markdown>}
                          <div className={`flex flex-wrap gap-2 ${showPrompt ? "mt-3" : ""}`}>
                            {g.choices.map((c) => {
                              const on = picked === c;
                              const isRight = locked && right === c;
                              const style = locked
                                ? isRight
                                  ? "border-success bg-success-subtle text-success-fg ring-1 ring-success"
                                  : on
                                    ? "border-danger bg-danger-subtle text-danger-fg ring-1 ring-danger"
                                    : "border-border opacity-60"
                                : on
                                  ? "border-brand bg-brand-subtle text-brand-fg ring-1 ring-brand"
                                  : "border-border hover:border-fg-subtle hover:bg-surface-2";
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  disabled={locked}
                                  onClick={() => pickRow(g.id, c)}
                                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 font-medium transition-colors duration-150 ${FS_META} ${style}`}
                                >
                                  {c}
                                  {isRight && <IconCheck className="size-4 shrink-0" />}
                                  {locked && on && !isRight && <IconX className="size-4 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                <div role={required === 1 ? "radiogroup" : "group"} aria-label="Answer options" className="mt-4 space-y-1.5 sm:space-y-2">
                  {q.options.map((opt, i) => {
                    const l = letter(i);
                    const on = selected.includes(l);
                    const isRight = result?.correct_answers.includes(l);
                    const crossed = !locked && (struck[qid]?.includes(l) ?? false);
                    const style = locked
                      ? isRight
                        ? "border-success bg-success-subtle ring-1 ring-success"
                        : on
                          ? "border-danger bg-danger-subtle ring-1 ring-danger"
                          : "border-border opacity-70"
                      : on
                        ? "border-brand bg-brand-subtle ring-1 ring-brand"
                        : crossed
                          ? "border-dashed border-border opacity-60 hover:opacity-100"
                          : "border-border hover:border-fg-subtle hover:bg-surface-2";
                    return (
                      <div key={l} className="relative">
                        <button
                          type="button"
                          onClick={() => toggle(i)}
                          aria-pressed={on}
                          disabled={locked}
                          className={`flex min-h-11 w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 sm:gap-3 sm:px-3.5 sm:py-2.5 ${locked ? "" : "pr-11 sm:pr-14"} ${style}`}
                        >
                          <span
                            className={`flex size-6 shrink-0 items-center justify-center text-label font-semibold ${required > 1 ? "rounded-md" : "rounded-full"} ${
                              locked && isRight ? "bg-success-solid text-white" : locked && on ? "bg-danger-solid text-white" : on ? "bg-brand text-on-brand" : "bg-surface-2 text-fg ring-1 ring-border"
                            }`}
                          >
                            {l}
                          </span>
                          <span className={`min-w-0 flex-1 ${crossed ? "line-through decoration-fg-muted" : ""}`}>
                            <Markdown zoom={false} className={`[&_p]:my-0 prose-p:leading-normal sm:prose-p:leading-relaxed ${FS_BASE}`}>{opt}</Markdown>
                          </span>
                          {locked && isRight && <IconCheck className="mt-1 size-5 shrink-0 text-success-fg" />}
                          {locked && on && !isRight && <IconX className="mt-1 size-5 shrink-0 text-danger-fg" />}
                        </button>
                        {!locked && (
                          <button
                            type="button"
                            onClick={() => toggleStrike(l)}
                            aria-pressed={crossed}
                            aria-label={`Cross out option ${l}`}
                            title={crossed ? "Bring this option back" : "Cross out this option"}
                            className={`absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md transition-colors sm:right-2 ${
                              crossed ? "bg-surface-2 text-fg" : "text-fg-subtle hover:bg-surface-2 hover:text-fg"
                            }`}
                          >
                            <IconStrike className="size-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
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

            <div className="mt-4 hidden border-t border-border-subtle pt-4 xl:block">{actionBar}</div>

            {result && (
              <section ref={resultRef} aria-live="polite" className="mt-4 scroll-mb-24 space-y-2 rounded-lg border border-border bg-surface-2 p-3 sm:p-4">
                <p className={`flex items-center gap-2 text-card font-semibold ${result.isCorrect ? "text-success-fg" : "text-danger-fg"}`}>
                  {result.isCorrect ? <IconCheck className="size-5" /> : <IconX className="size-5" />}
                  {result.isCorrect
                    ? "Correct"
                    : selected.length === 0
                      ? `Not answered. Correct answer: ${groups ? describeAnswers(result.correct_answers) : result.correct_answers.join(", ")}`
                      : `Incorrect. Correct answer: ${groups ? describeAnswers(result.correct_answers) : result.correct_answers.join(", ")}`}
                </p>
                {result.explanation && <Explanation key={qid} className={`prose-base ${FS_BASE}`}>{result.explanation}</Explanation>}
              </section>
            )}
          </article>

          <NoteEditor key={`${qid}:${noteReady}`} questionId={qid} initial={notes[qid] ?? ""} loaded={noteReady} onSaved={onNoteSaved} persist={persistNote} />
          <p className="hidden text-label text-fg-muted xl:block">Shortcuts: A–F choose an answer · Enter check / next · ← → navigate · Shift+F focus mode</p>
        </div>

        <aside className="hidden xl:sticky xl:top-20 xl:block" aria-label="Question navigator">
          {grid}
        </aside>
      </div>

      <div data-focus-bar className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:left-24 xl:hidden">
        {actionBar}
      </div>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} label={practicing ? "Finish session" : "Submit exam"}>
        <div className="space-y-4 p-5">
          <h2 className="text-section font-semibold">{practicing ? "Finish session?" : "Review before you submit"}</h2>
          {practicing ? (
            <p className="text-meta text-fg-muted">{`${total - answeredCount} ${total - answeredCount === 1 ? "question is" : "questions are"} not checked yet and will show as skipped.`}</p>
          ) : (
            <>
              <p className="text-meta text-fg-muted">
                {`${answeredCount - incompleteAt.length} of ${total} fully answered${incompleteAt.length ? ` · ${incompleteAt.length} incomplete` : ""}${unansweredAt.length ? ` · ${unansweredAt.length} unanswered` : ""}${flaggedAt.length ? ` · ${flaggedAt.length} flagged` : ""}. Incomplete and unanswered questions are marked wrong, and you cannot change answers after submitting.`}
              </p>
              {unansweredAt.length > 0 && (
                <JumpList
                  title="Unanswered"
                  positions={unansweredAt}
                  onPick={(i) => {
                    setConfirmOpen(false);
                    go(i);
                  }}
                />
              )}
              {incompleteAt.length > 0 && (
                <JumpList
                  title="Incomplete"
                  positions={incompleteAt}
                  onPick={(i) => {
                    setConfirmOpen(false);
                    go(i);
                  }}
                />
              )}
              {flaggedAt.length > 0 && (
                <JumpList
                  title="Flagged for review"
                  positions={flaggedAt}
                  onPick={(i) => {
                    setConfirmOpen(false);
                    go(i);
                  }}
                />
              )}
            </>
          )}
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" size="lg" onClick={() => setConfirmOpen(false)} className="flex-1">
              {practicing ? "Keep going" : "Back to exam"}
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setConfirmOpen(false);
                void submit();
              }}
              className="flex-1"
            >
              {practicing ? "Finish" : "Submit"}
            </Button>
          </div>
        </div>
      </Dialog>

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

      <ReportDialog
        key={qid}
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={sendReport}
        canReportSolution={!live}
        alreadyReported={reported.has(qid)}
      />
    </div>
  );
}
