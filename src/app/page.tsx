import { Suspense } from "react";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { EmailAuthForm } from "@/components/email-auth-form";

async function AuthError({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-600">
      Sign-in failed. Please try again.
    </p>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-8 px-4 text-center">
      <div className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
          Cloud certification prep
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">
          Practice for AWS, GCP and Azure exams
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          Untimed practice, timed mock exams, and personal notes saved per question.
        </p>
      </div>
      <GoogleSignInButton />
      <div className="flex w-full max-w-sm items-center gap-3 text-xs uppercase tracking-wide text-slate-400" aria-hidden>
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        or
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
      </div>
      <EmailAuthForm />
      <Suspense>
        <AuthError searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
