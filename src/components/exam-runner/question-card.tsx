"use client";

import Link from "next/link";
import type { Ref } from "react";
import { Markdown } from "@/components/markdown";
import { QuestionHighlights } from "@/components/question-highlights";
import { Badge } from "@/components/ui/badge";
import { IconCheck, IconX } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { describeAnswers, parseGroups } from "@/lib/grouped";
import type { Question } from "@/types/db";
import { GroupedRows, OptionList } from "./answer-options";
import { QuestionTools } from "./exam-bars";
import { Explanation } from "./explanation";
import { FS_BASE, FS_LG } from "./reading-size";
import type { Result } from "./use-checking";

type Props = {
  index: number;
  total: number;
  qid: string;
  /** Not there yet while it is being fetched. */
  q: Question | undefined;
  selected: string[];
  result: Result | null;
  /** No more picking: checked already, or a finished session. */
  locked: boolean;
  checking: boolean;
  practicing: boolean;
  isAdmin: boolean;
  struck: string[];
  /** Timed exam only. */
  flag?: { on: boolean; toggle: () => void };
  bookmarked: boolean;
  reported: boolean;
  resultRef: Ref<HTMLElement>;
  onBookmark: () => void;
  onReport: () => void;
  onToggle: (option: number) => void;
  onPickRow: (rowId: string, choice: string) => void;
  onStrike: (letter: string) => void;
  onShowAnswer: () => void;
};

/** One question in the usual view: its number and tools, the text, the options, and the solution once it is checked. */
export function QuestionCard({ index, total, qid, q, selected, result, locked, checking, practicing, isAdmin, struck, flag, bookmarked, reported, resultRef, onBookmark, onReport, onToggle, onPickRow, onStrike, onShowAnswer }: Props) {
  const required = q?.answer_count ?? 1;
  const groups = q ? parseGroups(q.options) : null;
  const correctText = result ? (groups ? describeAnswers(result.correct_answers) : result.correct_answers.join(", ")) : "";

  return (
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
          flag={flag}
          bookmarked={bookmarked}
          reported={reported}
          canReport={!!q}
          onBookmark={onBookmark}
          onReport={onReport}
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
            <GroupedRows groups={groups} selected={selected} correct={result?.correct_answers ?? null} locked={locked} onPick={onPickRow} />
          ) : (
            <OptionList options={q.options} required={required} selected={selected} correct={result?.correct_answers ?? null} struck={struck} locked={locked} onToggle={onToggle} onStrike={onStrike} />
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
                onClick={onShowAnswer}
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
  );
}
