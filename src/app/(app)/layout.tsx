import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/shell/app-shell";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { vendorsOf } from "@/lib/providers";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";

async function AuthedShell({ children }: { children: React.ReactNode }) {
  await connection(); // auth check reads the clock
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/");

  const meta = (claims.user_metadata ?? {}) as { full_name?: string; name?: string };
  const email = claims.email ?? "";
  const name = meta.full_name ?? meta.name ?? email ?? "Account";

  const [exams, access] = await Promise.all([getExams(), getMyAccess()]);
  const vendors = vendorsOf(allowedExams(access, exams));
  // The menu badges ("Reports" for an admin, "My reports" for everyone) come with the access answer: one call, no second round trip.
  const { openReports, unseenAnswers: newAnswers } = access;

  return (
    <AppShell vendors={vendors} isAdmin={access.isAdmin} openReports={openReports} newAnswers={newAnswers} user={{ name, email }}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}
