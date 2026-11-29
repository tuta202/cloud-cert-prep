import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Exam } from "@/types/db";

export type Access = { isAdmin: boolean; examIds: Set<string> };

/**
 * Who the caller is and which exams they may use. One database call per request (React `cache`), shared by the
 * layout and the page. The database enforces the same rule on questions and attempts; this is for what to show.
 */
export const getMyAccess = cache(async (): Promise<Access> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_access");
  if (error) throw new Error(`Could not load your access: ${error.message}`);
  const a = data as { is_admin: boolean; exam_ids: string[] };
  return { isAdmin: a.is_admin, examIds: new Set(a.exam_ids) };
});

export const allowedExams = (access: Access, exams: Exam[]) => exams.filter((e) => access.examIds.has(e.id));

/** For admin-only pages: anyone else gets the ordinary "not found" page. */
export async function requireAdmin() {
  if (!(await getMyAccess()).isAdmin) notFound();
}
