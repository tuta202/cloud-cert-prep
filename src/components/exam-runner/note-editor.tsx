"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/input";
import { IconNote } from "@/components/ui/icons";

type Status = "loading" | "idle" | "dirty" | "saving" | "saved" | "error";
const LABEL: Record<Status, string> = {
  loading: "Loading…",
  idle: "Saved to your account",
  dirty: "Unsaved changes…",
  saving: "Saving…",
  saved: "Saved",
  error: "Could not save. Will retry on your next edit",
};

/**
 * Per-user, per-question note with debounced autosave. Remount with key={questionId}.
 * The saved text is handed in by the page, so opening a question costs no request; only edits do.
 * `persist` stores the text (empty text means "delete the note") and returns an error message, or null when it worked.
 * Taking it as a prop keeps this component independent of how the page talks to the database.
 */
export function NoteEditor({
  questionId, initial, loaded, onSaved, persist,
}: {
  questionId: string;
  initial: string;
  loaded: boolean;
  onSaved: (id: string, content: string | null) => void;
  persist: (questionId: string, content: string) => Promise<string | null>;
}) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<Status>(loaded ? "idle" : "loading");
  const textRef = useRef(initial);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    setStatus("saving");
    const content = textRef.current;
    const empty = content.trim() === "";
    onSaved(questionId, empty ? null : content); // keep the runner's copy current so revisiting shows the latest text
    const error = await persist(questionId, empty ? "" : content);
    if (error) {
      dirty.current = true;
      setStatus("error");
      return;
    }
    setStatus(dirty.current ? "dirty" : "saved");
  }, [questionId, onSaved, persist]);

  // Flush pending edits when leaving the question.
  useEffect(
    () => () => {
      void save();
    },
    [save],
  );

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor="note" className="flex items-center gap-2 text-meta font-semibold">
          <IconNote className="size-4 text-fg-muted" />
          My note for this question
        </label>
        <span className="text-label text-fg-muted" aria-live="polite">
          {LABEL[status]}
        </span>
      </div>
      <Textarea
        id="note"
        value={text}
        disabled={!loaded}
        maxLength={5000}
        rows={4}
        placeholder="Write anything you want to remember. It is saved automatically."
        onChange={(e) => {
          textRef.current = e.target.value;
          dirty.current = true;
          setText(e.target.value);
          setStatus("dirty");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, 800);
        }}
        onBlur={() => void save()}
        className="bg-surface-2 text-meta"
      />
    </section>
  );
}
