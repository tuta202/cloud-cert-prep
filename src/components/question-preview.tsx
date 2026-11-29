"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { revealQuestion, saveQuestionNote } from "@/app/(app)/questions/[id]/actions";
import { NoteEditor } from "@/components/exam-runner/note-editor";
import { Button } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { describeAnswers, valueOfRow } from "@/lib/grouped";
import { letter } from "@/types/db";

type Reveal = { correct_answers: string[]; explanation: string };

/** A row of a grouped (HOTSPOT / DRAG DROP) question: its prompt is rendered on the server. */
export type PreviewGroup = { id: string; promptNode: React.ReactNode | null; choices: string[] };

// Only the explanation is rendered in the browser, and only after "Show answer": load the Markdown code on demand.
const Markdown = dynamic(() => import("@/components/markdown").then((m) => m.Markdown), { ssr: false });

/**
 * A question on its own, opened from a note. Nothing about answering is recorded: there are no options to pick
 * and no session; "Show answer" only reads the solution. The note stays editable.
 *
 * The question text and the options are rendered on the server and arrive as ready-made nodes, so the Markdown
 * library and the database client never ship to the browser for this page; the database is reached through
 * server actions instead.
 */
export function QuestionPreview({
  questionId, number, examTitle, examCode, initialNote, questionNode, optionNodes, groups,
}: {
  questionId: string;
  number: number;
  examTitle: string;
  examCode: string;
  initialNote: string;
  questionNode: React.ReactNode;
  optionNodes: React.ReactNode[];
  groups?: PreviewGroup[];
}) {
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function show() {
    setLoading(true);
    setError(null);
    const r = await revealQuestion(questionId);
    setLoading(false);
    if (!r) return setError("The answer is not available for this question.");
    setReveal(r);
  }

  return (
    <div className="space-y-4 xl:grid xl:grid-cols-[minmax(0,60rem)_minmax(24rem,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
      <article className="rounded-2xl border border-border bg-surface p-4 sm:p-7">
        <header className="mb-5 space-y-1 border-b border-border-subtle pb-4">
          <p className="text-meta font-medium text-fg-muted">
            {examCode} · {examTitle}
          </p>
          <p className="text-meta text-fg-muted tabular-nums">Question #{number}</p>
        </header>

        {questionNode}

        {groups ? (
          <div className="mt-6 space-y-3" aria-label="Answer rows">
            {groups.map((g) => {
              const right = reveal ? valueOfRow(reveal.correct_answers, g.id) : undefined;
              return (
                <div key={g.id} className="rounded-lg border border-border p-3 sm:p-4">
                  {g.promptNode}
                  <ul className={`flex flex-wrap gap-2 ${g.promptNode ? "mt-3" : ""}`}>
                    {g.choices.map((c) => {
                      const isRight = right === c;
                      return (
                        <li
                          key={c}
                          className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 text-meta font-medium ${
                            isRight ? "border-success bg-success-subtle text-success-fg ring-1 ring-success" : reveal ? "border-border opacity-60" : "border-border"
                          }`}
                        >
                          {c}
                          {isRight && <IconCheck className="size-4 shrink-0" />}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
        <ul className="mt-6 space-y-2.5" aria-label="Answer options">
          {optionNodes.map((node, i) => {
            const l = letter(i);
            const right = reveal?.correct_answers.includes(l);
            return (
              <li
                key={l}
                className={`flex min-h-12 items-start gap-3 rounded-lg border p-3 sm:p-3.5 ${
                  right ? "border-success bg-success-subtle ring-1 ring-success" : "border-border"
                }`}
              >
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-meta font-semibold ${
                    right ? "bg-success-solid text-white" : "bg-surface-2 text-fg ring-1 ring-border"
                  }`}
                >
                  {l}
                </span>
                <span className="min-w-0 flex-1">{node}</span>
                {right && <IconCheck className="mt-1 size-5 shrink-0 text-success-fg" />}
              </li>
            );
          })}
        </ul>
        )}

        {!reveal ? (
          <div className="mt-5 flex items-center gap-3">
            <Button variant="secondary" onClick={show} disabled={loading}>
              {loading ? "Loading…" : "Show answer"}
            </Button>
            {error && <p role="alert" className="text-meta text-danger-fg">{error}</p>}
          </div>
        ) : (
          <section aria-live="polite" className="mt-6 space-y-3 rounded-lg border border-border bg-surface-2 p-4 sm:p-5">
            <p className="text-card font-semibold">Correct answer: {groups ? describeAnswers(reveal.correct_answers) : reveal.correct_answers.join(", ")}</p>
            {reveal.explanation && <Markdown className="prose-base">{reveal.explanation}</Markdown>}
          </section>
        )}
      </article>

      {/* On wide screens the note sits beside the question and takes all the remaining width, with a taller box to write in. */}
      <aside className="xl:sticky xl:top-6 xl:[&_textarea]:min-h-80" aria-label="My note">
        <NoteEditor questionId={questionId} initial={initialNote} loaded onSaved={() => {}} persist={saveQuestionNote} />
      </aside>
    </div>
  );
}
