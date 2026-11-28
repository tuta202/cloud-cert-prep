"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-slate-600 dark:text-slate-400">{error.message || "An unexpected error occurred."}</p>
      <div className="flex gap-3">
        <button onClick={reset} className="min-h-11 rounded-xl bg-blue-600 px-5 font-semibold text-white">Try again</button>
        <a href="/dashboard" className="flex min-h-11 items-center rounded-xl border border-slate-300 px-5 font-semibold dark:border-slate-700">Dashboard</a>
      </div>
    </main>
  );
}
