import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import type { Exam } from "@/types/db";

/**
 * The exam catalog (titles, counts, pass marks). It is the same for everyone and rarely changes, so it is
 * fetched without a session (the `exams` table is readable by `anon`) and cached for all visitors.
 * After importing a new question bank it refreshes within ~10 minutes, or immediately via revalidateTag("exams").
 */
export async function getExams(): Promise<Exam[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  cacheTag("exams");

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db
    .from("exams")
    .select("id, code, provider, title, question_count, logo_url, default_duration_min, default_question_total, pass_percent")
    .order("provider")
    .order("title");
  if (error) throw new Error(`Could not load exams: ${error.message}`);
  return (data ?? []) as Exam[];
}
