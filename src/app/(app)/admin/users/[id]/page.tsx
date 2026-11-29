import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getExams } from "@/lib/exams";
import { requireAdmin } from "@/lib/access";
import { AccessForm } from "@/components/admin/access-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FlashMessage } from "@/components/ui/flash-message";
import { saveAccess } from "./actions";

type TargetUser = { id: string; email: string; created_at: string; last_sign_in_at: string | null; is_admin: boolean; exam_ids: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Manage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string; created?: string }> }) {
  await connection();
  await requireAdmin();
  const { id } = await params;
  const { saved, error, created } = await searchParams;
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
      {saved && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Access saved.</p>}

      {u.is_admin ? (
        <Card className="p-6 text-meta text-fg-muted">This account is an administrator and can use every exam.</Card>
      ) : (
        <AccessForm
          userId={u.id}
          exams={exams.map((e) => ({ id: e.id, code: e.code, title: e.title, provider: e.provider, question_count: e.question_count }))}
          initial={u.exam_ids}
          action={saveAccess}
        />
      )}
    </div>
  );
}

export default function ManageUserPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string; created?: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Access" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <Manage {...props} />
    </Suspense>
  );
}
