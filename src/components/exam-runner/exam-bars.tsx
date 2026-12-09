"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconAlert, IconArrowLeft, IconArrowRight, IconBookmark, IconCheck, IconChevronRight, IconClock, IconFlag, IconGrid } from "@/components/ui/icons";
import { clock, type Pace } from "@/lib/exam-progress";
import { FocusButton } from "./focus-button";
import { TextSizeControl } from "./text-size-control";
import type { SaveState } from "./use-answer-queue";

export function ExamTopRow({
  attemptId,
  examCode,
  examTitle,
  reviewing,
  summary,
  text,
  onFinish,
  finishing,
}: {
  attemptId: string;
  examCode: string;
  examTitle: string;
  reviewing: boolean;
  summary: string;
  text: { scale: number; canSmaller: boolean; canLarger: boolean; smaller: () => void; larger: () => void };
  /** Practice only: "Finish session". */
  onFinish?: () => void;
  finishing: boolean;
}) {
  return (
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
        <TextSizeControl scale={text.scale} canSmaller={text.canSmaller} canLarger={text.canLarger} onSmaller={text.smaller} onLarger={text.larger} />
        <span className="text-fg-muted tabular-nums">{summary}</span>
        {onFinish && (
          <Button variant="secondary" size="sm" onClick={onFinish} disabled={finishing}>
            Finish session
          </Button>
        )}
      </span>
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
      <Button variant="secondary" size="lg" onClick={onPrev} disabled={first} aria-label="Previous question" className="w-11 shrink-0 px-0 sm:w-auto sm:px-5">
        <IconArrowLeft className="size-4" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      {mode === "retry" && (
        <Button variant="secondary" size="lg" onClick={onRetry} className="min-w-0 flex-1 sm:flex-none">
          Retry
        </Button>
      )}
      {mode === "check" && (
        <Button size="lg" onClick={onCheck} disabled={!canCheck || checking} className="min-w-0 flex-1 sm:flex-none">
          {checking ? "Checking…" : "Check answer"}
        </Button>
      )}
      {onFinish ? (
        <Button size="lg" onClick={onFinish} disabled={finishing} className="shrink-0 px-4 sm:px-5">
          {finishing ? "Finishing…" : "Finish"}
          <IconCheck className="size-4" />
        </Button>
      ) : (
        <Button variant={mode === "check" ? "secondary" : "primary"} size="lg" onClick={onNext} disabled={last} className={mode === "plain" ? "min-w-0 flex-1 sm:flex-none" : "shrink-0 px-4 sm:px-5"}>
          Next
          <IconArrowRight className="size-4" />
        </Button>
      )}
      <Button variant="secondary" size="lg" onClick={onGrid} aria-label="Open question list" className="w-11 shrink-0 px-0! xl:hidden">
        <IconGrid />
      </Button>
    </div>
  );
}
