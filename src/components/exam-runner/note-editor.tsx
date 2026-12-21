"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NoteText } from "@/components/note-text";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { IconNote } from "@/components/ui/icons";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { IMAGE_TYPES, MAX_INPUT_BYTES, altFromFileName, imageProblem, insertImageLine, isImageType } from "@/lib/images";
import { uploadNoteImage } from "@/lib/upload-image";

const MAX_NOTE = 5000; // the database refuses more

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
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const caret = useRef<number | null>(null); // where the cursor goes after a picture is put in
  const fileRef = useRef<HTMLInputElement>(null);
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

  const change = (value: string) => {
    textRef.current = value;
    dirty.current = true;
    setText(value);
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 800); // also saves a picture that arrives after the question was left
  };

  async function addImages(files: File[]) {
    setProblem(null);
    for (const file of files) {
      const invalid = imageProblem(file, MAX_INPUT_BYTES);
      if (invalid) {
        setProblem(invalid);
        continue;
      }
      setUploading((n) => n + 1);
      const result = await uploadNoteImage(file).catch(() => ({ ok: false as const, error: "Could not upload the image. Please try again." }));
      setUploading((n) => n - 1);
      if (!result.ok) {
        setProblem(result.error);
        continue;
      }
      const at = boxRef.current?.selectionStart ?? textRef.current.length;
      const next = insertImageLine(textRef.current, at, `![${altFromFileName(file.name)}](${result.url})`);
      if (next.text.length > MAX_NOTE) {
        setProblem("This note is full. Remove some text to add the image.");
        continue;
      }
      caret.current = next.caret;
      change(next.text);
    }
  }

  useEffect(() => {
    if (caret.current === null) return;
    boxRef.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);

  useLeaveWarning(uploading > 0, "An image is still uploading. Leave anyway?");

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
        <>
          <Textarea
            ref={boxRef}
            id="note"
            value={text}
            disabled={!loaded}
            maxLength={MAX_NOTE}
            rows={4}
            placeholder="Write anything you want to remember. Markdown works, and you can paste or drop images. It is saved automatically."
            onChange={(e) => change(e.target.value)}
            onPaste={(e) => {
              const images = Array.from(e.clipboardData.files).filter((file) => isImageType(file.type));
              if (images.length === 0) return;
              e.preventDefault();
              void addImages(images);
            }}
            onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
            onDrop={(e) => {
              const files = Array.from(e.dataTransfer.files);
              if (files.length === 0) return;
              e.preventDefault(); // or the browser opens the file in place of the page
              void addImages(files);
            }}
            onBlur={() => void save()}
            className="bg-surface-2 text-meta"
          />
          <input
            ref={fileRef}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => {
              void addImages(Array.from(e.target.files ?? []));
              e.target.value = ""; // the same file can be chosen again
            }}
          />
          <Button variant="secondary" size="sm" className="mt-2" disabled={!loaded} onClick={() => fileRef.current?.click()}>
            Add image
          </Button>
        </>
      ) : (
        <NoteText text={text} className="rounded-lg border border-border p-3 text-meta" />
      )}
      {uploading > 0 && <p role="status" className="mt-2 text-label text-fg-muted">Uploading image…</p>}
      {problem && <p role="alert" className="mt-2 text-label text-danger-fg">{problem}</p>}
    </section>
  );
}
