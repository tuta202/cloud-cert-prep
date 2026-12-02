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
  // The badge on "Reports": questions with an open report. Only an administrator asks, and a failure just hides the badge.
  // The badge on "My reports": answers to the person's own reports they have not read. Same rule: a failure hides it.
  const count = (name: "admin_open_report_count" | "my_unseen_report_count") =>
    supabase.rpc(name).then(({ data }) => (typeof data === "number" ? data : 0));
  const [openReports, newAnswers] = await Promise.all([access.isAdmin ? count("admin_open_report_count") : 0, count("my_unseen_report_count")]);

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
