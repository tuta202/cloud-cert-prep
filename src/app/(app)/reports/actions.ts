"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** `mark_my_reports_seen` only touches the caller's own rows. The layout holds the badge, so it is refreshed here. */
export async function markReportsSeen() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_my_reports_seen");
  if (!error) revalidatePath("/", "layout");
}
