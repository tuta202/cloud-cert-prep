"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Open one question in a fresh single-question practice session. */
export async function openQuestion(formData: FormData) {
  const questionId = String(formData.get("questionId") ?? "");
  const supabase = await createClient();
  const { data: q } = await supabase.from("questions").select("exam_id").eq("id", questionId).maybeSingle();
  if (!q) redirect("/notes");
  const { data: id, error } = await supabase.rpc("create_attempt", {
    p_exam_id: q.exam_id, p_mode: "practice", p_config: { ids: [questionId] },
  });
  if (error || !id) redirect("/notes");
  redirect(`/attempts/${id}`);
}
