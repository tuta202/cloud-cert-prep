"use client";

import Link from "next/link";
import { useContext, useEffect, useRef, useState } from "react";
import { OpenNavContext } from "@/components/shell/nav-context";
import { ThemeMenu } from "@/components/theme-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconAlert, IconArrowLeft, IconArrowRight, IconBookmark, IconCheck, IconClock, IconFlag, IconGrid, IconMenu } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { clock, type Pace } from "@/lib/exam-progress";
import { FocusButton } from "./focus-button";
import { TextSizeControl } from "./text-size-control";
import type { SaveState } from "./use-answer-queue";
import { keepOnScreen } from "@/lib/keep-on-screen";

/** The buttons of the header row. A phone has room for one button, which opens them. */
function ExamControls({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Session options"
        className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface text-body font-bold text-fg-muted sm:hidden"
      >
        <span aria-hidden>⋯</span>
      </button>
      <div ref={open ? keepOnScreen : undefined} className={cn("items-center gap-2 sm:static sm:mt-0 sm:flex sm:w-auto sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none", open ? "absolute right-0 top-full z-30 mt-2 flex w-max rounded-xl border border-border bg-surface p-2 shadow-lg" : "hidden")}>
        {children}
      </div>
    </div>
  );
}

export function ExamTopRow({
  attemptId,
  examCode,
  examTitle,
  reviewing,
  kind,
  practice,
  text,
  onFinish,
  finishing,
  onSheet,
}: {
  attemptId: string;
  examCode: string;
  examTitle: string;
  reviewing: boolean;
  /** "Practice", "Mock exam" or "Review". */
  kind: string;
  /** Practice only: how far the session is. A timed exam counts in the timer bar. */
  practice?: { checked: number; correct: number; total: number };
  text: { scale: number; canSmaller: boolean; canLarger: boolean; smaller: () => void; larger: () => void };
  /** Practice only: "Finish session". */
  onFinish?: () => void;
  finishing: boolean;
  /** Practice only: switch to the spreadsheet view. */
  onSheet?: () => void;
}) {
  const openNav = useContext(OpenNavContext);
  return (
    <div className="space-y-2 text-meta">
      <div className="flex items-center gap-2 sm:gap-4">
        {openNav && (
          <button type="button" onClick={openNav} aria-label="Open navigation" className="-ml-1.5 flex size-10 shrink-0 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden">
            <IconMenu />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {reviewing ? (
            <Link href={`/attempts/${attemptId}/result`} className="inline-flex min-h-6 items-center gap-1.5 text-fg-muted transition-colors hover:text-fg">
              <IconArrowLeft className="size-4" />
              Back to results
            </Link>
          ) : (
            <Link href={`/exams/${examCode}`} className="block truncate text-body font-semibold text-fg hover:underline">
              {examTitle}
            </Link>
          )}
          <p className="truncate text-label text-fg-muted">{kind}</p>
        </div>
        <ExamControls>
          {/* Focus mode hides the side navigation, which only a wide screen has. */}
          <span className="hidden lg:block">
            <FocusButton />
          </span>
          <TextSizeControl scale={text.scale} canSmaller={text.canSmaller} canLarger={text.canLarger} onSmaller={text.smaller} onLarger={text.larger} />
          <ThemeMenu />
          {/* A desk disguise: a phone screen would not pass for a spreadsheet. */}
          {onSheet && (
            <span className="hidden lg:block">
              <Button variant="ghost" size="sm" onClick={onSheet} title="Ctrl+`">
                Sheet view
              </Button>
            </span>
          )}
          {onFinish && (
            <Button variant="secondary" size="sm" onClick={onFinish} disabled={finishing}>
              Finish session
            </Button>
          )}
        </ExamControls>
      </div>
      {practice && practice.total > 0 && (
        <div className="flex items-center gap-3">
          <div role="progressbar" aria-label="Questions checked" aria-valuemin={0} aria-valuemax={practice.total} aria-valuenow={practice.checked} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(practice.checked / practice.total) * 100}%` }} />
          </div>
          <p className="shrink-0 text-label tabular-nums text-fg-muted">
            {practice.checked} checked · {practice.correct} correct
          </p>
        </div>
      )}
    </div>
  );
}

const urgency = (remaining: number | null, base: string) => (remaining !== null && remaining <= 60 ? "text-danger-fg" : remaining !== null && remaining <= 600 ? "text-warning-fg" : base);

export function TimerBar({
  remaining,
  answered,
  total,
  perQuestion,
  pace,
  saveState,
  submitting,
  onReview,
}: {
  remaining: number | null;
  answered: number;
  total: number;
  perQuestion: number | null;
  pace: Pace | null;
  saveState: SaveState;
  submitting: boolean;
  onReview: () => void;
}) {
  return (
    <div className="sticky top-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 px-3 py-1.5 backdrop-blur sm:rounded-2xl sm:px-4 sm:py-2.5 lg:top-4">
      <div className="flex items-center gap-2 sm:gap-2.5">
        <IconClock className={`size-4 sm:size-5 ${urgency(remaining, "text-fg-muted")}`} />
        <div role="timer" aria-label="Time remaining" className={`font-mono text-lg font-semibold tabular-nums sm:text-xl ${urgency(remaining, "text-fg")}`}>
          {remaining === null ? "--:--" : clock(remaining)}
        </div>
        <span className="text-label tabular-nums text-fg-muted sm:hidden">
          {answered}/{total}
        </span>
        {perQuestion !== null && <span className="hidden text-label tabular-nums text-fg-muted md:inline">≈ {clock(perQuestion)} per question left</span>}
        {pace && (
          // Wrapped: Badge sets its own display, so `hidden` on the Badge itself would not hide it on phones.
          <span className="hidden md:inline-flex">
            <Badge tone={pace === "ahead" ? "success" : pace === "behind" ? "warning" : "neutral"}>{pace === "ahead" ? "Ahead of pace" : pace === "behind" ? "Behind pace" : "On pace"}</Badge>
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
        <Button size="sm" onClick={onReview} disabled={submitting} aria-label="Review answers and submit the exam" className="sm:h-10 sm:px-4 sm:text-body">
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
  );
}

const toggleBtn = "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-meta font-medium transition-colors duration-150";
const toggleOn = "border-warning/50 bg-warning-subtle text-warning-fg";
const toggleOff = "border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg";

export function QuestionTools({
  flag,
  bookmarked,
  reported,
  canReport,
  onBookmark,
  onReport,
}: {
  /** Timed exam only. */
  flag?: { on: boolean; toggle: () => void };
  bookmarked: boolean;
  reported: boolean;
  canReport: boolean;
  onBookmark: () => void;
  onReport: () => void;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      {flag && (
        <button onClick={flag.toggle} aria-pressed={flag.on} className={`${toggleBtn} ${flag.on ? "border-danger/40 bg-danger-subtle text-danger-fg" : toggleOff}`}>
          <IconFlag filled={flag.on} className="size-4" />
          <span className="hidden sm:inline">{flag.on ? "Flagged" : "Flag for review"}</span>
          <span className="sm:hidden">{flag.on ? "Flagged" : "Flag"}</span>
        </button>
      )}
      <button onClick={onBookmark} aria-pressed={bookmarked} className={`${toggleBtn} ${bookmarked ? toggleOn : toggleOff}`}>
        <IconBookmark filled={bookmarked} className="size-4" />
        {bookmarked ? "Bookmarked" : "Bookmark"}
      </button>
      <button
        onClick={onReport}
        disabled={!canReport}
        aria-haspopup="dialog"
        aria-label={reported ? "You reported this question. Edit your report" : "Report a problem with this question"}
        title="Report a problem with this question"
        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-meta font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 sm:w-auto sm:px-3 ${reported ? toggleOn : toggleOff}`}
      >
        <IconAlert className="size-4" />
        <span className="hidden sm:inline">{reported ? "Reported" : "Report"}</span>
      </button>
    </span>
  );
}

export function ActionBar({
  first,
  last,
  mode,
  canCheck,
  checking,
  finishing,
  onPrev,
  onNext,
  onCheck,
  onRetry,
  onFinish,
  onGrid,
}: {
  first: boolean;
  last: boolean;
  /** "check": practice, not checked yet; "retry": practice, checked; "plain": timed exam or review. */
  mode: "check" | "retry" | "plain";
  canCheck: boolean;
  checking: boolean;
  finishing: boolean;
  onPrev: () => void;
  onNext: () => void;
  onCheck: () => void;
  onRetry: () => void;
  /** Practice on its last question: "Finish" takes the place of "Next". */
  onFinish?: () => void;
  onGrid: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="lg" onClick={onPrev} disabled={first} aria-label="Previous question" className="w-11 shrink-0 px-0! sm:w-auto sm:px-5!">
        <IconArrowLeft className="size-4" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      {mode === "retry" && (
        <Button variant="secondary" size="lg" onClick={onRetry} className="shrink-0 px-4 sm:px-5">
          Retry
        </Button>
      )}
      {mode === "check" && (
        <Button size="lg" onClick={onCheck} disabled={!canCheck || checking} className="min-w-0 flex-1 sm:flex-none">
          {checking ? "Checking…" : "Check answer"}
        </Button>
      )}
      {onFinish ? (
        <Button size="lg" onClick={onFinish} disabled={finishing} className={mode === "check" ? "shrink-0 px-4 sm:px-5" : "min-w-0 flex-1 sm:flex-none"}>
          {finishing ? "Finishing…" : "Finish"}
          <IconCheck className="size-4" />
        </Button>
      ) : (
        <Button variant={mode === "check" ? "secondary" : "primary"} size="lg" onClick={onNext} disabled={last} className={mode === "check" ? "shrink-0 px-4 sm:px-5" : "min-w-0 flex-1 sm:flex-none"}>
          {/* on the narrowest phones "Check answer" needs the room */}
          <span className={mode === "check" ? "max-[22rem]:sr-only" : undefined}>Next</span>
          <IconArrowRight className="size-4" />
        </Button>
      )}
      <Button variant="secondary" size="lg" onClick={onGrid} aria-label="Open question list" className="w-11 shrink-0 px-0! xl:hidden">
        <IconGrid />
      </Button>
    </div>
  );
}
