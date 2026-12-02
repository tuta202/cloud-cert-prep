import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Goal } from "@/lib/goals";

export type Dashboard = {
  progress: { exam_id: string; answered: number }[];
  notes: number;
  mocks: number;
  activity: { day: string; n: number }[];
  /** study goals of the person, one per exam (see src/lib/goals.ts) */
  goals: Goal[];
  open: { id: string; mode: "practice" | "timed"; current_index: number; total: number; answered: number; started_at: string; exam_title: string }[];
};

/** Everything the dashboard shows, in one database call. `cache` shares the result between the page's sections. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_dashboard");
  if (error || !data) throw new Error(`Could not load dashboard: ${error?.message ?? "no data"}`);
  // `goals` is absent while the study_goals migration has not reached the database yet: show none instead of failing.
  const dash = data as Omit<Dashboard, "goals"> & { goals?: Goal[] | null };
  return { ...dash, goals: dash.goals ?? [] };
});
