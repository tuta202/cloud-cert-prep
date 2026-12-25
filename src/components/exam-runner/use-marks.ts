"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useToast } from "@/components/ui/toast";
import { reportError, type ReportCategory } from "@/lib/reports";
import type { createClient } from "@/lib/supabase/client";

type Args = {
  supabase: ReturnType<typeof createClient>;
  attemptId: string;
  questionIds: string[];
  /** The question on screen. */
  qid: string;
  live: boolean;
  initialFlagged: string[];
  bookmarks: Set<string>;
  setBookmarks: Dispatch<SetStateAction<Set<string>>>;
  setReported: Dispatch<SetStateAction<Set<string>>>;
  onError: (message: string) => void;
};

/** What the person pins on a question besides the answer: a bookmark, a flag (timed exam) and a report. */
export function useMarks({ supabase, attemptId, questionIds, qid, live, initialFlagged, bookmarks, setBookmarks, setReported, onError }: Args) {
  const { toast } = useToast();
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set(initialFlagged));
  const flagChain = useRef<Promise<unknown>>(Promise.resolve());

  async function toggleBookmark() {
    const on = bookmarks.has(qid);
    const flip = (prev: Set<string>, add: boolean) => {
      const n = new Set(prev);
      if (add) n.add(qid);
      else n.delete(qid);
      return n;
    };
    setBookmarks((prev) => flip(prev, !on));
    const { error } = on ? await supabase.from("question_bookmarks").delete().eq("question_id", qid) : await supabase.from("question_bookmarks").insert({ question_id: qid });
    if (error) {
      onError(error.message);
      setBookmarks((prev) => flip(prev, on));
    }
  }

  async function sendReport(category: ReportCategory, message: string): Promise<string | null> {
    const id = qid;
    const { error } = await supabase.rpc("report_question", { p_question_id: id, p_category: category, p_message: message, p_attempt_id: attemptId });
    if (error) return reportError(error);
    setReported((prev) => new Set(prev).add(id));
    toast("Thanks, your report was sent.", "success");
    return null;
  }

  /** Writes are chained so they cannot arrive out of order. */
  function toggleFlag() {
    if (!live) return;
    const next = new Set(flagged);
    if (!next.delete(qid)) next.add(qid);
    setFlagged(next);
    const list = questionIds.filter((id) => next.has(id));
    flagChain.current = flagChain.current.then(async () => {
      const { error } = await supabase.from("attempts").update({ flagged: list }).eq("id", attemptId);
      if (error) onError(`Could not save the flag: ${error.message}`);
    });
  }

  return { flagged, toggleBookmark, sendReport, toggleFlag };
}
