"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NoteText } from "@/components/note-text";
import { Button } from "@/components/ui/button";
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

/** Remount with key={questionId}. `persist` stores the text (empty deletes the note) and returns an error message or null; as a prop it keeps this component free of database code. */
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
  // A written note is read as Markdown; an empty one opens ready for typing. Leaving the box does not switch back by itself: the
  // change of height would move the buttons under the pointer and lose the click.
  const [editing, setEditing] = useState(initial.trim() === "");
  const focusBox = useRef(false); // only after Edit, so that opening a question does not steal the keyboard
  const boxRef = useRef<HTMLTextAreaElement>(null);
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

  useEffect(() => {
    if (!editing || !focusBox.current) return;
    focusBox.current = false;
    const box = boxRef.current;
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }, [editing]);

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor={editing ? "note" : undefined} className="flex items-center gap-2 text-meta font-semibold">
          <IconNote className="size-4 text-fg-muted" />
          My note for this question
        </label>
        <div className="flex items-center gap-2">
          <span className="text-label text-fg-muted" aria-live="polite">
            {LABEL[status]}
          </span>
          {text.trim() !== "" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                focusBox.current = !editing;
                setEditing(!editing);
                if (editing) void save();
              }}
            >
              {editing ? "Done" : "Edit"}
            </Button>
          )}
        </div>
      </div>
      {editing ? (
        <Textarea
          ref={boxRef}
          id="note"
          value={text}
          disabled={!loaded}
          maxLength={5000}
          rows={4}
          placeholder="Write anything you want to remember. Markdown works. It is saved automatically."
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
      ) : (
        <NoteText text={text} className="rounded-lg border border-border p-3 text-meta" />
      )}
    </section>
  );
}
