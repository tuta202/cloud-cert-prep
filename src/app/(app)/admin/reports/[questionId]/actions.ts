"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/admin-guard";
import { REPORT_MESSAGE_MAX } from "@/lib/reports";

/** `admin_resolve_reports` checks the caller is an admin with their own session: no elevated key. */
export async function closeReports(formData: FormData) {
  const questionId = String(formData.get("questionId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!isUuid(questionId) || (status !== "resolved" && status !== "dismissed")) redirect("/admin/reports");
  const note = String(formData.get("note") ?? "").trim().slice(0, REPORT_MESSAGE_MAX);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_reports", { p_question_id: questionId, p_status: status, p_note: note });
  // The badge on "Reports" lives in the layout, which a soft navigation would otherwise keep as it was.
  if (!error) revalidatePath("/", "layout");
  redirect(error ? `/admin/reports/${questionId}?error=1` : `/admin/reports?closed=${status}`);
}
