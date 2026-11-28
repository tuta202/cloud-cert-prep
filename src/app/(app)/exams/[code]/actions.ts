"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const POOLS = ["all", "unanswered", "wrong", "bookmarked", "noted"];

/** Start a fresh practice session (closing any open one) over the chosen pool. */
export async function startPractice(formData: FormData) {
  const examId = String(formData.get("examId") ?? "");
  const code = String(formData.get("code") ?? "");
  const source = POOLS.includes(String(formData.get("source"))) ? String(formData.get("source")) : "all";
  const supabase = await createClient();

  await supabase.rpc("close_practice_attempts", { p_exam_id: examId });
  const { data: id, error } = await supabase.rpc("create_attempt", { p_exam_id: examId, p_mode: "practice", p_config: { source } });
  if (error || !id) redirect(`/exams/${code}?error=${encodeURIComponent(error?.message ?? "Could not start")}`);
  redirect(`/attempts/${id}`);
}

const SOURCES = ["all", "unanswered", "wrong", "bookmarked", "noted"];
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(Math.round(n) || lo, lo), hi);

/** Create a timed attempt. The server picks the questions and fixes the deadline. */
export async function startTimed(formData: FormData) {
  const examId = String(formData.get("examId") ?? "");
  const code = String(formData.get("code") ?? "");
  const source = SOURCES.includes(String(formData.get("source"))) ? String(formData.get("source")) : "all";
  const count = clamp(Number(formData.get("count")), 1, 1000);
  const minutes = clamp(Number(formData.get("minutes")), 1, 600);
  const shuffleQ = formData.get("shuffle") === "on";

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_attempt", {
    p_exam_id: examId,
    p_mode: "timed",
    p_config: { source, count, shuffleQ, durationSec: minutes * 60, showAnswer: false },
  });
  if (error || !id) redirect(`/exams/${code}?error=${encodeURIComponent(error?.message ?? "Could not start")}`);
  redirect(`/attempts/${id}`);
}
