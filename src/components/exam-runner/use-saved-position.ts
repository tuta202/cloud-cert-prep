"use client";

import { useCallback, useEffect, useRef } from "react";
import type { createClient } from "@/lib/supabase/client";

/**
 * Remembers where the person stopped. Writes are throttled (one per few seconds, plus one when leaving or hiding the tab) instead of
 * one per question, which would be hundreds of writes in a long session.
 */
export function useSavedPosition({ supabase, attemptId, index, initialIndex, reviewing }: { supabase: ReturnType<typeof createClient>; attemptId: string; index: number; initialIndex: number; reviewing: boolean }) {
  const indexRef = useRef(index);
  const savedIndex = useRef(initialIndex);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (reviewing || indexRef.current === savedIndex.current) return;
    savedIndex.current = indexRef.current;
    // The query builder only sends the request when awaited or .then() is called, so `void` alone would do nothing.
    supabase.from("attempts").update({ current_index: indexRef.current }).eq("id", attemptId).then(({ error }) => {
      if (error) savedIndex.current = -1; // retry on the next flush
    });
  }, [supabase, attemptId, reviewing]);

  useEffect(() => {
    indexRef.current = index;
    if (!timer.current) timer.current = setTimeout(flush, 8000);
  }, [index, flush]);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);
}
