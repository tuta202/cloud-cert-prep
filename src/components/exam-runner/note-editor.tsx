"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Status = "loading" | "idle" | "dirty" | "saving" | "saved" | "error";
const LABEL: Record<Status, string> = {
  loading: "Loading…", idle: "Saved to your account", dirty: "Unsaved changes…",
  saving: "Saving…", saved: "Saved", error: "Could not save — retrying on next edit",
};

/** Per-user, per-question note with debounced autosave. Remount with key={questionId}. */
export function NoteEditor({ questionId, onHasNote }: { questionId: string; onHasNote: (id: string, has: boolean) => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("loading");
  const textRef = useRef("");
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    setStatus("saving");
    const content = textRef.current;
    const empty = content.trim() === "";
    const { error } = empty
      ? await supabase.from("question_notes").delete().eq("question_id", questionId)
      : await supabase.from("question_notes").upsert({ question_id: questionId, content, updated_at: new Date().toISOString() }, { onConflict: "user_id,question_id" });
    if (error) {
      dirty.current = true;
      setStatus("error");
      return;
    }
    onHasNote(questionId, !empty);
    setStatus(dirty.current ? "dirty" : "saved");
  }, [supabase, questionId, onHasNote]);

  useEffect(() => {
    let cancelled = false;
    supabase.from("question_notes").select("content").eq("question_id", questionId).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      if (!dirty.current) {
        textRef.current = data?.content ?? "";
        setText(textRef.current);
      }
      setStatus("idle");
    });
    return () => { cancelled = true; };
  }, [supabase, questionId]);

  // Flush pending edits when leaving the question.
  useEffect(() => () => { void save(); }, [save]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor="note" className="text-sm font-semibold">📝 My note for this question</label>
        <span className="text-xs text-slate-500" aria-live="polite">{LABEL[status]}</span>
      </div>
      <textarea
        id="note"
        value={text}
        disabled={status === "loading"}
        maxLength={5000}
        rows={4}
        placeholder="Write anything you want to remember — it is saved automatically."
        onChange={(e) => {
          textRef.current = e.target.value;
          dirty.current = true;
          setText(e.target.value);
          setStatus("dirty");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, 800);
        }}
        onBlur={() => void save()}
        className="w-full resize-y rounded-xl border border-slate-300 bg-slate-50 p-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-900"
      />
    </section>
  );
}
