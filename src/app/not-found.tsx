import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-slate-600 dark:text-slate-400">It may have been removed, or it belongs to another account.</p>
      <Link href="/dashboard" className="flex min-h-11 items-center rounded-xl bg-blue-600 px-5 font-semibold text-white">Back to dashboard</Link>
    </main>
  );
}
