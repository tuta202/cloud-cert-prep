"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { MAX_INPUT_BYTES, altFromFileName, imageProblem, insertImageLine } from "@/lib/images";
import { uploadNoteImage } from "@/lib/upload-image";

export const MAX_NOTE = 5000; // the database refuses more

export type NoteStatus = "loading" | "idle" | "dirty" | "saving" | "saved" | "error";

export type NoteDraftProps = {
  questionId: string;
  initial: string;
  loaded: boolean;
  onSaved: (id: string, content: string | null) => void;
  /** Stores the text (empty deletes the note) and returns an error message or null. */
  persist: (questionId: string, content: string) => Promise<string | null>;
};

/** The note being written on one question: saved by itself a moment after typing stops and on leaving, pictures included. */
export function useNoteDraft({ questionId, initial, loaded, onSaved, persist }: NoteDraftProps) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<NoteStatus>(loaded ? "idle" : "loading");
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef(initial);
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const caret = useRef<number | null>(null); // where the cursor goes after a picture is put in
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

  return { text, status, uploading, problem, boxRef, change, addImages, save };
}
