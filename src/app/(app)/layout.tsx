import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell, type ShellExam } from "@/components/shell/app-shell";

async function AuthedShell({ children }: { children: React.ReactNode }) {
  await connection(); // auth check reads the clock
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/");

  const meta = (claims.user_metadata ?? {}) as { full_name?: string; name?: string };
  const email = claims.email ?? "";
  const name = meta.full_name ?? meta.name ?? email ?? "Account";

  const { data: exams } = await supabase.from("exams").select("code, title, provider").order("provider").order("title");

  return (
    <AppShell exams={(exams ?? []) as ShellExam[]} user={{ name, email }}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}
