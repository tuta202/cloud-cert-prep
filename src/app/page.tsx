import { Suspense } from "react";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { EmailAuthForm } from "@/components/email-auth-form";
import { Card } from "@/components/ui/card";

async function AuthError({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
      Sign-in failed. Please try again.
    </p>
  );
}

const FEATURES = ["Untimed practice with explanations", "Timed mock exams with results", "Personal notes on every question"];

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-4 text-center">
          <span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-brand text-card font-bold text-on-brand" aria-hidden>
            C
          </span>
          <div className="space-y-1.5">
            <h1 className="text-balance text-2xl font-semibold tracking-tight">Sign in to CloudCert Prep</h1>
            <p className="text-meta text-fg-muted">Practice for AWS, Google Cloud and Azure certification exams.</p>
          </div>
        </div>

        <Card className="space-y-5 p-6">
          <Suspense>
            <AuthError searchParams={searchParams} />
          </Suspense>
          <GoogleSignInButton />
          <div className="flex items-center gap-3 text-label uppercase tracking-wide text-fg-muted" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          <EmailAuthForm />
        </Card>

        <ul className="space-y-1.5 text-center text-label text-fg-muted">
          {FEATURES.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </main>
  );
}
