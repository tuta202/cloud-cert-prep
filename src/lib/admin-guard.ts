import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type TargetUser = { id: string; email: string; created_at: string; last_sign_in_at: string | null; is_admin: boolean; exam_ids: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

/**
 * Everything an admin-only server action needs, after proving the caller is an admin with *their own* session
 * (the database answers `is_admin()`). Only then is the service-role client created, so a request from anyone else
 * never reaches code that can bypass the security rules.
 */
export async function adminCall() {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) return { ok: false as const, error: "Only an administrator can do this." };
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "This server is missing the service key, so accounts cannot be managed from here." };
  const { data: auth } = await supabase.auth.getClaims();
  return { ok: true as const, supabase, admin, actorId: (auth?.claims?.sub as string | undefined) ?? "" };
}

/**
 * The account an action is about. Administrators are refused: they are managed in the database by hand, which keeps
 * one admin from locking out or deleting another from the web.
 */
export async function loadManageableUser(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<{ user: TargetUser } | { error: string }> {
  if (!isUuid(id)) return { error: "That account was not found." };
  const { data, error } = await supabase.rpc("admin_get_user", { p_user_id: id });
  if (error || !data) return { error: "That account was not found." };
  const user = data as TargetUser;
  if (user.is_admin) return { error: "Administrator accounts cannot be changed here." };
  return { user };
}

/** Write one line to the admin activity log. A logging failure never undoes the change that was just made. */
export async function logAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  action: "user_created" | "password_reset" | "email_changed" | "user_deleted" | "access_changed",
  target: { id: string | null; email: string },
  details: Record<string, unknown> = {},
) {
  await supabase.rpc("admin_log", { p_action: action, p_target_id: target.id, p_target_email: target.email, p_details: details });
}
