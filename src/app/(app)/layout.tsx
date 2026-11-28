import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function AuthedShell({ children }: { children: React.ReactNode }) {
  await connection(); // auth check reads the clock
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/");

  const meta = (claims.user_metadata ?? {}) as { full_name?: string; name?: string };
  const name = meta.full_name ?? meta.name ?? claims.email ?? "Account";

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <nav className="flex items-center gap-4 text-sm font-medium">
            <Link href="/dashboard" className="text-base font-bold">
              CloudCert<span className="text-blue-600">Prep</span>
            </Link>
            <Link href="/notes" className="text-slate-600 hover:text-blue-600 dark:text-slate-400">Notes</Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden max-w-48 truncate text-slate-600 sm:inline dark:text-slate-400">
              {name}
            </span>
            <form action="/auth/signout" method="post">
              <button className="min-h-9 rounded-lg border border-slate-300 px-3 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}
