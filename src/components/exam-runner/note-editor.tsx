"use client";

import { useEffect, useRef, useState } from "react";
import { NoteText } from "@/components/note-text";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { IconNote } from "@/components/ui/icons";
import { IMAGE_TYPES, isImageType } from "@/lib/images";
import { MAX_NOTE, useNoteDraft, type NoteDraftProps, type NoteStatus } from "./use-note-draft";

const LABEL: Record<NoteStatus, string> = {
  loading: "Loading…",
  idle: "Saved to your account",
  dirty: "Unsaved changes…",
  saving: "Saving…",
  saved: "Saved",
  error: "Could not save. Will retry on your next edit",
};

/** Remount with key={questionId}. `persist` is a prop so that this component stays free of database code. */
export function NoteEditor(props: NoteDraftProps) {
  const { initial, loaded } = props;
  const { text, status, uploading, problem, boxRef, change, addImages, save } = useNoteDraft(props);
  // A written note is read as Markdown; an empty one opens ready for typing. Leaving the box does not switch back by itself: the
  // change of height would move the buttons under the pointer and lose the click.
  const [editing, setEditing] = useState(initial.trim() === "");
  const focusBox = useRef(false); // only after Edit, so that opening a question does not steal the keyboard
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing || !focusBox.current) return;
    focusBox.current = false;
    const box = boxRef.current;
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }, [editing, boxRef]);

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
