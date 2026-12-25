"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { createClient } from "@/lib/supabase/client";
import type { useAnswerQueue } from "./use-answer-queue";

type Args = {
  supabase: ReturnType<typeof createClient>;
  attemptId: string;
  queue: ReturnType<typeof useAnswerQueue>;
  onError: (message: string) => void;
};

/** Handing the session in: once, and only when every answer has reached the database. */
export function useSubmitAttempt({ supabase, attemptId, queue, onError }: Args) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const submittingNow = useRef(false);

  /** `force` is for the deadline: whatever could not be saved by then is lost either way. */
  async function submit(force = false) {
    if (submittingNow.current) return;
    submittingNow.current = true;
    setSubmitting(true);
    await queue.flush();
    if (!force && queue.pending() > 0) {
      onError("Some answers are not saved yet. Check your connection, wait for “Saved”, then submit again.");
      submittingNow.current = false;
      setSubmitting(false);
      return;
    }
    const { error } = await supabase.rpc("submit_attempt", { p_attempt_id: attemptId });
    if (error) {
      onError(error.message);
      submittingNow.current = false;
      setSubmitting(false);
      return;
    }
    router.push(`/attempts/${attemptId}/result`);
  }

  return { submitting, submit };
}
