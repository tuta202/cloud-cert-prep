import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Dashboard = {
  progress: { exam_id: string; answered: number; correct: number }[];
  notes: number;
  mocks: number;
  activity: { day: string; n: number }[];
  open: { id: string; mode: "practice" | "timed" | "exam"; current_index: number; total: number; started_at: string; exam_title: string }[];
  done: { id: string; submitted_at: string | null; score_percent: number | null; correct_count: number | null; total: number; exam_title: string; pass_percent: number }[];
};

/** Everything the dashboard shows, in one database call. `cache` shares the result between the page's sections. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_dashboard");
  if (error || !data) throw new Error(`Could not load dashboard: ${error?.message ?? "no data"}`);
  return data as Dashboard;
});
