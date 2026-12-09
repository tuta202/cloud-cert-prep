"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLeaveWarning } from "@/components/use-leave-warning";
import type { createClient } from "@/lib/supabase/client";

export type SaveState = "saved" | "saving" | "retrying";

/**
 * Live-exam answers waiting to be saved (the latest pick per question). A failed save is retried with a growing delay, and again
 * as soon as the connection or the tab is back: weak signal, offline.
 */
export function useAnswerQueue({ supabase, attemptId, live, onError }: { supabase: ReturnType<typeof createClient>; attemptId: string; live: boolean; onError: (message: string) => void }) {
  const unsaved = useRef(new Map<string, string[]>());
  const flushing = useRef<Promise<void> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryDelay = useRef(1500);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const [saveState, setSaveState] = useState<SaveState>("saved");

  const flush = useCallback((): Promise<void> => {
    if (flushing.current) return flushing.current;
    const run = async () => {
      while (unsaved.current.size > 0) {
        const [id, sel] = unsaved.current.entries().next().value as [string, string[]];
        setSaveState("saving");
        const { error } = await supabase.rpc("save_answer", { p_attempt_id: attemptId, p_question_id: id, p_selected: sel });
        if (error) {
          if (!error.code || /fetch|network|timeout|load failed/i.test(error.message)) {
            setSaveState("retrying");
            retryTimer.current = setTimeout(() => {
              retryTimer.current = null;
              void flushRef.current();
            }, retryDelay.current);
            retryDelay.current = Math.min(retryDelay.current * 2, 15000);
            return;
          }
          unsaved.current.delete(id); // the server refused it (for example time is up): retrying cannot help
          onError(`Could not save your answer: ${error.message}`);
          continue;
        }
        retryDelay.current = 1500;
        if (unsaved.current.get(id) === sel) unsaved.current.delete(id); // a newer pick stays queued
      }
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      setSaveState("saved");
    };
    const p = run().finally(() => {
      flushing.current = null;
      if (unsaved.current.size > 0 && !retryTimer.current) void flushRef.current();
    });
    flushing.current = p;
    return p;
  }, [supabase, attemptId, onError]);
  useEffect(() => {
    flushRef.current = flush;
  });

  useEffect(() => {
    if (!live) return;
    const retryNow = () => {
      if (unsaved.current.size === 0) return;
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      void flushRef.current();
    };
    const onVisible = () => document.visibilityState === "visible" && retryNow();
    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", retryNow);
      document.removeEventListener("visibilitychange", onVisible);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [live]);

  // The queue is a ref, so it is asked at the moment of leaving.
  useLeaveWarning(live ? () => unsaved.current.size > 0 : false, "Some answers are not saved yet. If you leave now they are lost. Leave anyway?");

  const enqueue = (questionId: string, selected: string[]) => {
    unsaved.current.set(questionId, selected);
    void flush();
  };
  const pending = () => unsaved.current.size;

  return { saveState, enqueue, flush, pending };
}
