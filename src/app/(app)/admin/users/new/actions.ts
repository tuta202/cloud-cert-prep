"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailError, normalizeEmail, passwordError } from "@/lib/auth-validation";

export type CreateUserState = { error?: string; email?: string };

/**
 * Create an account (email + password) for someone. Anyone who is not an admin is refused before the service-role
 * client is even created. The account is confirmed at once: the admin gave the email, so there is no inbox to check.
 */
export async function createUser(_prev: CreateUserState, formData: FormData): Promise<CreateUserState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) return { error: "Only an administrator can create accounts.", email };

  const invalid = emailError(email) ?? passwordError(password, "signup");
  if (invalid) return { error: invalid, email };

  const admin = createAdminClient();
  if (!admin) return { error: "Creating accounts is not set up on this server (missing service key).", email };

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.code === "user_already_exists") return { error: "An account with this email already exists.", email };
    if (error?.code === "weak_password") return { error: "That password is too weak. Use at least 8 characters.", email };
    return { error: "Could not create the account. Please try again.", email };
  }
  redirect(`/admin/users/${data.user.id}?created=1`);
}
