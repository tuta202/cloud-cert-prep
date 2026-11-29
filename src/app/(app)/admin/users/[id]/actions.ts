"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminCall, isUuid, loadManageableUser, logAdmin } from "@/lib/admin-guard";
import { emailError, normalizeEmail, passwordError } from "@/lib/auth-validation";

/** Replace the exams a user may use with the ticked ones. The database refuses anyone who is not an admin. */
export async function saveAccess(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  if (!isUuid(userId)) redirect("/admin/users");
  const examIds = formData.getAll("exam").map(String).filter(isUuid);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_access", { p_user_id: userId, p_exam_ids: examIds });
  if (!error) {
    const { data: u } = await supabase.rpc("admin_get_user", { p_user_id: userId });
    await logAdmin(supabase, "access_changed", { id: userId, email: (u as { email?: string } | null)?.email ?? "" }, { exams: examIds.length });
  }
  redirect(`/admin/users/${userId}?${error ? "error=1" : "saved=1"}`);
}

export type AccountActionState = { error?: string; done?: boolean };

/**
 * Set a new password for someone else (they forgot theirs, or the first one was typed wrong).
 * Only an admin gets past `adminCall`; the target must not be an admin (admins change their own password on the Account
 * page, so one admin cannot take over another). The person is signed out everywhere and must choose their own
 * password at the next sign-in.
 */
export async function resetPassword(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;

  const password = String(formData.get("password") ?? "");
  const invalid = passwordError(password, "signup");
  if (invalid) return { error: invalid };

  const { error } = await call.admin.auth.admin.updateUserById(user.id, { password, app_metadata: { must_change_password: true } });
  if (error) {
    if (error.code === "same_password") return { error: "That is already this account's password." };
    if (error.code === "weak_password") return { error: "That password is too weak. Use at least 8 characters." };
    return { error: "Could not change the password. Please try again." };
  }
  await call.supabase.rpc("admin_revoke_sessions", { p_user_id: user.id });
  await logAdmin(call.supabase, "password_reset", { id: user.id, email: user.email });
  return { done: true };
}

/** Fix a wrongly typed email. The account keeps its data and exam access; the person is signed out everywhere. */
export async function changeEmail(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const invalid = emailError(email);
  if (invalid) return { error: invalid };
  if (email === user.email.toLowerCase()) return { error: "That is already this account's email." };

  const { error } = await call.admin.auth.admin.updateUserById(user.id, { email, email_confirm: true });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists" || /already (been )?registered|already exists/i.test(error.message)) {
      return { error: "Another account already uses this email." };
    }
    return { error: "Could not change the email. Please try again." };
  }
  await call.supabase.rpc("admin_revoke_sessions", { p_user_id: user.id });
  await logAdmin(call.supabase, "email_changed", { id: user.id, email }, { from: user.email, to: email });
  redirect(`/admin/users/${user.id}?emailChanged=1`);
}

/**
 * Delete an account for good. The admin must type the account's email (checked here, not only in the browser).
 * Every table with the person's data (attempts and answers, notes, bookmarks, progress, exam access) is removed by
 * ON DELETE CASCADE when the user row goes. The log line keeps only the email, so the action stays traceable.
 */
export async function deleteUser(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;
  if (user.id === call.actorId) return { error: "You cannot delete your own account." };

  if (normalizeEmail(String(formData.get("confirmEmail") ?? "")) !== user.email.toLowerCase()) {
    return { error: "The email you typed does not match this account." };
  }

  const { error } = await call.admin.auth.admin.deleteUser(user.id);
  if (error) return { error: "Could not delete the account. Please try again." };
  await logAdmin(call.supabase, "user_deleted", { id: user.id, email: user.email });
  redirect("/admin/users?deleted=1");
}
