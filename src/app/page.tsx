import { Suspense } from "react";
import { SignInForm } from "@/components/sign-in-form";
import { ThemeMenu } from "@/components/theme-menu";
import { IconCap, IconClock, IconNote, IconPlay } from "@/components/ui/icons";
import { PROVIDERS } from "@/lib/providers";

export const metadata = { title: "Sign in" };

async function AuthError({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
      Sign-in failed. Please try again.
    </p>
  );
}

const FEATURES = [
  { icon: IconPlay, title: "Untimed practice", text: "Check each answer and read the explanation as you go." },
  { icon: IconClock, title: "Timed mock exams", text: "Real exam pacing, with a full review of your results." },
  { icon: IconNote, title: "Personal notes", text: "Keep your own notes on every question." },
];

function Brand({ className }: { className?: string }) {
  return (
    <div className={className}>
      <span className="flex size-10 items-center justify-center rounded-full bg-white text-sidebar" aria-hidden>
        <IconCap className="size-5" />
      </span>
      <span className="text-card font-semibold">CloudCert Prep</span>
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-on-brand">
      Skip to content
    </a>
    <main id="main-content" className="grid min-h-dvh bg-surface lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-sidebar-fg lg:flex">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-sidebar-active/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-accent/10 blur-3xl" />

        <Brand className="relative flex items-center gap-3 text-white" />

        <div className="relative max-w-lg space-y-10">
          <div className="space-y-4">
            <h2 className="text-balance text-4xl font-semibold leading-tight tracking-tight text-white">Practice smarter for your next certification.</h2>
            <p className="text-body leading-7 text-sidebar-fg">Cloud, security, project management and testing exams, in one place.</p>
          </div>
          <ul className="space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/10" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="text-body font-semibold text-white">{title}</p>
                  <p className="text-meta text-sidebar-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <ul className="relative flex flex-wrap gap-2" aria-label="Exam vendors">
          {PROVIDERS.map((p) => (
            <li key={p.slug} className="rounded-full bg-white/10 px-3 py-1 text-label font-medium text-sidebar-fg ring-1 ring-white/10">
              {p.label}
            </li>
          ))}
        </ul>
      </aside>

      {/* Sign-in */}
      <section className="relative flex flex-col items-center justify-center px-5 py-12 sm:px-8">
        {/* wrapper: ThemeMenu's own root is already `relative`, and cn() does not resolve conflicting position classes */}
        <div className="absolute right-3 top-3">
          <ThemeMenu />
        </div>
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-6">
            <Brand className="flex items-center gap-3 text-fg lg:hidden [&>span:first-child]:bg-brand [&>span:first-child]:text-on-brand" />
            <div className="space-y-1.5">
              <h1 className="text-balance text-3xl font-semibold tracking-tight">Welcome back</h1>
              <p className="text-body text-fg-muted">Sign in to continue your preparation.</p>
            </div>
          </div>

          <Suspense>
            <AuthError searchParams={searchParams} />
          </Suspense>
          <SignInForm />

          <p className="rounded-xl bg-surface-2 px-4 py-3 text-center text-meta text-fg-muted">
            No account yet? Accounts are created by the administrator. Ask them to set one up for you.
          </p>
        </div>

        {/* Fixed year on purpose: reading the clock in a statically rendered page is not allowed with Cache Components. */}
        <footer className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-1 px-5 text-center text-label text-fg-muted">
          <span aria-hidden className="mb-2 h-px w-10 bg-border" />
          <p>© 2026 Tran Anh Tu. All rights reserved.</p>
        </footer>
      </section>
    </main>
    </>
  );
}
