"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(Math.round(n) || lo, lo), hi);
const POOLS = ["all", "unanswered", "wrong", "bookmarked", "noted"];

/**
 * Failures go back to the exam page as a short code, never as text: the page maps the code to a sentence
 * (see ERRORS in page.tsx), so nobody can put their own words on the banner with a crafted link.
 */
const errorCode = (message?: string) => (/no questions match/i.test(message ?? "") ? "empty" : /not signed in/i.test(message ?? "") ? "signin" : "generic");
const back = (code: string, error: "empty" | "signin" | "generic" | "running"): never => redirect(`/exams/${code}?error=${error}`);

/**
 * Start a fresh practice session over the chosen pool or range. The previous open session is retired in the
 * same database transaction, so a selection that turns out empty leaves it untouched.
 */
export async function startPractice(formData: FormData) {
  const examId = String(formData.get("examId") ?? "");
  const code = String(formData.get("code") ?? "");
  // "range" is a choice in the same dropdown as the pools: every question between two numbers.
  const picked = String(formData.get("source"));
  const source = POOLS.includes(picked) ? picked : "all";
  let range: { from: number; to: number } | null = null;
  if (picked === "range") {
    const a = clamp(Number(formData.get("from")), 1, 100000);
    const b = clamp(Number(formData.get("to")), 1, 100000);
    range = { from: Math.min(a, b), to: Math.max(a, b) };
  }
  const supabase = await createClient();
  const config = range ? { source, ...range } : { source };
  const { data: id, error } = await supabase.rpc("start_practice", { p_exam_id: examId, p_config: config });
  if (error || !id) back(code, errorCode(error?.message));
  redirect(`/attempts/${id}`);
}

const SOURCES = ["all", "unanswered", "wrong", "bookmarked", "noted"];

/** Create a timed attempt. The server picks the questions and fixes the deadline. */
export async function startTimed(formData: FormData) {
  const examId = String(formData.get("examId") ?? "");
  const code = String(formData.get("code") ?? "");
  const source = SOURCES.includes(String(formData.get("source"))) ? String(formData.get("source")) : "all";
  const count = clamp(Number(formData.get("count")), 1, 1000);
  const minutes = clamp(Number(formData.get("minutes")), 1, 600);
  const shuffleQ = formData.get("shuffle") === "on";

  const supabase = await createClient();

  // One running exam per exam title: a second clock would silently keep ticking in the background.
  const { data: running } = await supabase
    .from("attempts").select("id")
    .eq("exam_id", examId).eq("mode", "timed").eq("status", "in_progress").gt("deadline_at", new Date().toISOString())
    .limit(1).maybeSingle();
  if (running) back(code, "running");

  const { data: id, error } = await supabase.rpc("create_attempt", {
    p_exam_id: examId,
    p_mode: "timed",
    p_config: { source, count, shuffleQ, durationSec: minutes * 60, showAnswer: false },
  });
  if (error || !id) back(code, errorCode(error?.message));
  redirect(`/attempts/${id}`);
}

/** Throw away a timed exam that is still running. Nothing is graded or recorded. */
export async function abandonTimed(formData: FormData) {
  const attemptId = String(formData.get("attemptId") ?? "");
  const code = String(formData.get("code") ?? "");
  const supabase = await createClient();
  await supabase.rpc("discard_attempt", { p_attempt_id: attemptId });
  redirect(`/exams/${code}`);
}
