import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Exam } from "@/types/db";

export type Access = {
  isAdmin: boolean;
  examIds: Set<string>;
  /** closed reports of mine that I have not read yet (badge on "My reports") */
  unseenAnswers: number;
  /** questions with an open report, 0 unless I am an admin (badge on "Reports") */
  openReports: number;
};

/**
 * Who the caller is, which exams they may use and the numbers on the menu badges. One database call per request (React `cache`), shared by the
 * layout and the page. The database enforces the same rule on questions and attempts; this is for what to show.
 */
export const getMyAccess = cache(async (): Promise<Access> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_access");
  if (error) throw new Error(`Could not load your access: ${error.message}`);
  const a = data as { is_admin: boolean; exam_ids: string[]; unseen_answers?: number; open_reports?: number };
  return { isAdmin: a.is_admin, examIds: new Set(a.exam_ids), unseenAnswers: a.unseen_answers ?? 0, openReports: a.open_reports ?? 0 };
});

export const allowedExams = (access: Access, exams: Exam[]) => exams.filter((e) => access.examIds.has(e.id));

/** For admin-only pages: anyone else gets the ordinary "not found" page. */
export async function requireAdmin() {
  if (!(await getMyAccess()).isAdmin) notFound();
}
