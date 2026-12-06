import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { requireAdmin } from "@/lib/access";
import { AccessForm } from "@/components/admin/access-form";
import { ChangeEmailForm } from "@/components/admin/change-email-form";
import { DeleteUserForm } from "@/components/admin/delete-user-form";
import { ResetPasswordForm } from "@/components/admin/reset-password-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FlashMessage } from "@/components/ui/flash-message";
import { saveAccess } from "./actions";

export const metadata = { title: "User access" };

type TargetUser = { id: string; email: string; created_at: string; last_sign_in_at: string | null; is_admin: boolean; exam_ids: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Manage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string; created?: string; emailChanged?: string }> }) {
  await connection();
  await requireAdmin();
  const { id } = await params;
  const { saved, error, created, emailChanged } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: user, error: userError }, exams] = await Promise.all([supabase.rpc("admin_get_user", { p_user_id: id }), getExams()]);
  if (userError || !user) notFound();
  const u = user as TargetUser;

  return (
    <div className="space-y-6">
      <PageHeader title={u.email} description="Choose the exams this account can use." />

      {error && <FlashMessage message="Could not save. Please try again." />}
      {created && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Account created. Choose the exams it can use, then save.</p>}
      {emailChanged && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Email changed. The person was signed out everywhere and signs in with the new email.</p>}
      {saved && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Access saved.</p>}

      {u.is_admin ? (
        <Card className="p-6 text-meta text-fg-muted">This account is an administrator and can use every exam.</Card>
      ) : (
        <>
        <AccessForm
          userId={u.id}
          exams={exams.map((e) => ({ id: e.id, code: e.code, title: e.title, provider: e.provider, question_count: e.question_count }))}
          initial={u.exam_ids}
          action={saveAccess}
        />
        <Card className="max-w-xl space-y-4 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-card font-semibold">Email</h2>
            <p className="text-meta text-fg-muted">Typed it wrong? Change it here instead of deleting the account.</p>
          </div>
          <ChangeEmailForm userId={u.id} email={u.email} />
        </Card>
        <Card className="max-w-xl space-y-4 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-card font-semibold">Password</h2>
            <p className="text-meta text-fg-muted">Set a new password if this person forgot theirs.</p>
          </div>
          <ResetPasswordForm userId={u.id} />
        </Card>
        <Card className="max-w-xl space-y-4 border-danger/40 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-card font-semibold text-danger-fg">Delete account</h2>
            <p className="text-meta text-fg-muted">
              Removes the account for good, together with its attempts and answers, notes, bookmarks, progress and exam access. This cannot be undone.
            </p>
          </div>
          <DeleteUserForm userId={u.id} email={u.email} />
        </Card>
        </>
      )}
    </div>
  );
}

export default function ManageUserPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string; created?: string; emailChanged?: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Access" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <Manage {...props} />
    </Suspense>
  );
}
