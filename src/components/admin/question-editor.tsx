"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Button, buttonClass } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RequiredMark, RequiredNote, Textarea } from "@/components/ui/input";
import { LETTER_PREFIX } from "@/lib/question-validation";
import { letter } from "@/types/db";
import { saveQuestion, type EditQuestionState } from "@/app/(app)/admin/questions/[id]/actions";

const MAX_OPTIONS = 12;

type Props = {
  id: string;
  questionText: string;
  options: string[];
  correctAnswers: string[];
  explanation: string;
  /** HOTSPOT / DRAG DROP: one "groupN:prompt | choices" row per option, edited as plain lines. */
  grouped: boolean;
  /** Every option starts with its own letter ("A. ..."): the letters are kept and renumbered on save. */
  prefixed: boolean;
  cancelHref: string;
  /** Where to go after saving, when the editor was opened from the review queue (a path the action checks again). */
  returnTo?: string;
};

type Item = { key: number; text: string; correct: boolean };

/** Edit one question: text, options, correct answers and explanation, with a live preview of the Markdown. */
export function QuestionEditor({ id, questionText, options, correctAnswers, explanation, grouped, prefixed, cancelHref, returnTo }: Props) {
  const [state, formAction, pending] = useActionState<EditQuestionState, FormData>(saveQuestion, {});
  const [text, setText] = useState(questionText);
  const [expl, setExpl] = useState(explanation);
  const nextKey = useRef(options.length);
  const [items, setItems] = useState<Item[]>(() =>
    grouped ? [] : options.map((o, i) => ({ key: i, text: prefixed ? o.replace(LETTER_PREFIX, "") : o, correct: correctAnswers.includes(letter(i)) })),
  );
  const [rawOptions, setRawOptions] = useState(options.join("\n"));
  const [rawCorrect, setRawCorrect] = useState(correctAnswers.join("\n"));

  // What the form held when it opened, to tell whether there is anything to lose. (After a successful save the page moves on by itself: no link is clicked.)
  const fingerprint = () => JSON.stringify([text, expl, items.map((i) => [i.text, i.correct]), rawOptions, rawCorrect]);
  const [opened] = useState(fingerprint);
  useLeaveWarning(fingerprint() !== opened, "This question has changes that are not saved. Leave this page and lose them?");

  const update = (key: number, patch: Partial<Item>) => setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  const move = (index: number, by: -1 | 1) =>
    setItems((prev) => {
      const to = index + by;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });

  return (
    <form action={formAction} className="space-y-8">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="mode" value={grouped ? "grouped" : "ordinary"} />
      <input type="hidden" name="prefixed" value={prefixed ? "1" : "0"} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <RequiredNote />

      <section className="space-y-3" aria-labelledby="q-text">
        <h2 id="q-text" className="text-card font-semibold">Question</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-meta font-medium">Text (Markdown) <RequiredMark /></span>
            <Textarea name="text" value={text} onChange={(e) => setText(e.target.value)} rows={8} maxLength={20000} className="font-mono text-meta" required />
          </label>
          <div className="space-y-1.5">
            <span className="block text-meta font-medium text-fg-muted">Preview</span>
            <div className="min-h-24 rounded-lg border border-border-subtle p-3">
              <Markdown className="prose-sm">{text}</Markdown>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="q-options">
        <h2 id="q-options" className="text-card font-semibold">{grouped ? "Rows" : "Options"} <RequiredMark /></h2>
        {grouped ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="block text-meta font-medium">One row per line <RequiredMark /></span>
              <Textarea name="rawOptions" value={rawOptions} onChange={(e) => setRawOptions(e.target.value)} rows={8} className="font-mono text-meta" spellCheck={false} required />
              <span className="block text-label text-fg-muted">
                Format: <code>group1:Statement | Yes, No</code>. The choices come after the bar, separated by commas.
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="block text-meta font-medium">Correct answers, one per row <RequiredMark /></span>
              <Textarea name="rawCorrect" value={rawCorrect} onChange={(e) => setRawCorrect(e.target.value)} rows={8} className="font-mono text-meta" spellCheck={false} required />
              <span className="block text-label text-fg-muted">
                Format: <code>group1:No</code>. Each answer must be one of that row&apos;s choices.
              </span>
            </label>
          </div>
        ) : (
          <>
            <ol className="space-y-3">
              {items.map((it, i) => (
                <li key={it.key} className="rounded-xl border border-border p-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-2 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-meta font-semibold" aria-hidden>
                      {letter(i)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <Textarea
                        name="option"
                        value={it.text}
                        onChange={(e) => update(it.key, { text: e.target.value })}
                        rows={2}
                        aria-label={`Option ${letter(i)}`}
                        className="min-h-14 text-meta"
                        required
                      />
                      {it.correct && <input type="hidden" name="correct" value={letter(i)} />}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <Checkbox label="Correct answer" checked={it.correct} onChange={(e) => update(it.key, { correct: e.target.checked })} />
                        <span className="ml-auto flex gap-1">
                          <Button type="button" variant="ghost" size="sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move option ${letter(i)} up`}>
                            Up
                          </Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move option ${letter(i)} down`}>
                            Down
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setItems((prev) => prev.filter((x) => x.key !== it.key))}
                            disabled={items.length <= 2}
                            aria-label={`Remove option ${letter(i)}`}
                            className="text-danger-fg"
                          >
                            Remove
                          </Button>
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-label text-fg-muted">Tick at least one option as a correct answer.</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={items.length >= MAX_OPTIONS}
              onClick={() => setItems((prev) => [...prev, { key: nextKey.current++, text: "", correct: false }])}
            >
              Add option
            </Button>
          </>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="q-expl">
        <h2 id="q-expl" className="text-card font-semibold">Explanation <span className="text-meta font-normal text-fg-muted">(optional)</span></h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-meta font-medium">Text (Markdown)</span>
            <Textarea name="explanation" value={expl} onChange={(e) => setExpl(e.target.value)} rows={6} maxLength={20000} className="font-mono text-meta" />
          </label>
          <div className="space-y-1.5">
            <span className="block text-meta font-medium text-fg-muted">Preview</span>
            <div className="min-h-24 rounded-lg border border-border-subtle p-3">
              <Markdown className="prose-sm">{expl}</Markdown>
            </div>
          </div>
        </div>
      </section>

      {state.errors && state.errors.length > 0 && (
        <div role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          <p className="font-medium">The question was not saved.</p>
          <ul className="mt-1 list-disc pl-5">
            {state.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save question"}
        </Button>
        <Link href={cancelHref} className={buttonClass({ variant: "secondary", size: "lg" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
