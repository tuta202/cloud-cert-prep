"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Replace the exams a user may use with the ticked ones. The database refuses anyone who is not an admin. */
export async function saveAccess(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  if (!UUID.test(userId)) redirect("/admin/users");
  const examIds = formData.getAll("exam").map(String).filter((v) => UUID.test(v));

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_access", { p_user_id: userId, p_exam_ids: examIds });
  redirect(`/admin/users/${userId}?${error ? "error=1" : "saved=1"}`);
}
