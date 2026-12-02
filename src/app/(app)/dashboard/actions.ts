"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { GOAL_ERRORS, goalErrorCode, parseGoalInput } from "@/lib/goals";

export type GoalState = { error?: string; done?: boolean };

/**
 * Create or change the goal of one exam. The form is checked here with the same rules as the database (src/lib/goals.ts);
 * the database checks again, and its answers come back as short codes mapped to fixed sentences, never as raw text.
 */
export async function saveGoal(_prev: GoalState, formData: FormData): Promise<GoalState> {
  const parsed = parseGoalInput({
    examId: String(formData.get("examId") ?? ""),
    examDate: String(formData.get("examDate") ?? ""),
    dailyTarget: String(formData.get("dailyTarget") ?? ""),
    timeZone: String(formData.get("timeZone") ?? ""),
  });
  if (!parsed.ok) return { error: GOAL_ERRORS[parsed.error] };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_exam_goal", {
    p_exam_id: parsed.goal.examId,
    p_exam_date: parsed.goal.examDate,
    p_daily_target: parsed.goal.dailyTarget,
    p_timezone: parsed.goal.timeZone,
  });
  if (error) return { error: GOAL_ERRORS[goalErrorCode(error.message)] };

  revalidatePath("/dashboard");
  return { done: true };
}

/** Remove the goal of one exam. Answers already given are untouched, so setting the goal again brings the streak back. */
export async function deleteGoal(_prev: GoalState, formData: FormData): Promise<GoalState> {
  const examId = String(formData.get("examId") ?? "");
  if (!examId) return { error: GOAL_ERRORS.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_exam_goal", { p_exam_id: examId });
  if (error) return { error: GOAL_ERRORS[goalErrorCode(error.message)] };

  revalidatePath("/dashboard");
  return { done: true };
}
