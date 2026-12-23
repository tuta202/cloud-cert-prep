"use client";

import { useEffect, useState } from "react";
import { NoteText } from "@/components/note-text";
import { isImageType } from "@/lib/images";
import { MAX_NOTE, useNoteDraft, type NoteDraftProps } from "../use-note-draft";

const STATE = { loading: "#GETTING_DATA", idle: "", dirty: "Editing…", saving: "Saving…", saved: "Saved", error: "#NOT_SAVED (type again to retry)" } as const;

/** The person's note on the question, as a cell: click to type, leave to read. Remount with key={questionId}. */
export function NoteCell(props: NoteDraftProps) {
  const { text, status, uploading, problem, boxRef, change, addImages, save } = useNoteDraft(props);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const box = boxRef.current;
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }, [editing, boxRef]);

  const message = problem ?? (uploading > 0 ? "Uploading image…" : STATE[status]);
  return (
    <>
      {editing ? (
        <textarea
          ref={boxRef}
          className="xl-edit"
          aria-label="Comment"
          value={text}
          maxLength={MAX_NOTE}
          rows={Math.max(3, text.split("\n").length + 1)}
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
            e.preventDefault();
            void addImages(files);
          }}
          onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
          onBlur={() => {
            setEditing(false);
            void save();
          }}
        />
      ) : (
        // Not one big button: the note can hold links and pictures of its own.
        <div className="xl-note" onClick={() => props.loaded && setEditing(true)}>
          {text.trim() !== "" && <NoteText text={text} className="xl-md" />}
          <button type="button" className="xl-note-edit" disabled={!props.loaded} onClick={() => setEditing(true)}>
            {text.trim() === "" ? "Add comment…" : "Edit comment"}
          </button>
        </div>
      )}
      {message && (
        <div className="xl-hint" role="status">
          {message}
        </div>
      )}
    </>
  );
}
