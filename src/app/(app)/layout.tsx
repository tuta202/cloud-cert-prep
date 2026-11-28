import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell, type ShellExam } from "@/components/shell/app-shell";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";
import { getExams } from "@/lib/exams";

async function AuthedShell({ children }: { children: React.ReactNode }) {
  await connection(); // auth check reads the clock
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/");

  const meta = (claims.user_metadata ?? {}) as { full_name?: string; name?: string };
  const email = claims.email ?? "";
  const name = meta.full_name ?? meta.name ?? email ?? "Account";

  const exams: ShellExam[] = await getExams(); // cached for every visitor, no database call on most page views

  return (
    <AppShell exams={exams} user={{ name, email }}>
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
