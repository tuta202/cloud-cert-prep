import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholder with the same geometry as AppShell, shown while the server checks the session and loads
 * the nav. It keeps the first paint from being a blank page and avoids layout shift when the real shell arrives.
 */
export function ShellSkeleton() {
  return (
    <div className="min-h-dvh bg-surface" aria-busy="true" aria-label="Loading">
      <div className="flex min-h-dvh w-full lg:gap-8 lg:p-3">
        <aside className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-[72px] shrink-0 self-start lg:block">
          <div className="flex h-full flex-col items-center rounded-[22px] bg-sidebar py-5 shadow-xl shadow-slate-900/10">
            <span className="size-11 rounded-full bg-white/90" />
            <div className="mt-6 flex flex-1 flex-col items-center gap-2">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-11 rounded-xl bg-white/10" />
              ))}
              <span className="my-1 h-px w-6 bg-white/10" />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span key={i} className="size-11 rounded-xl bg-white/5" />
              ))}
            </div>
            <span className="size-11 rounded-xl bg-white/5" />
          </div>
        </aside>

        <div className="min-w-0 flex-1 lg:pr-5">
          <header className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:h-20 lg:px-0">
            <Skeleton className="size-10 rounded-xl lg:hidden" />
            <Skeleton className="h-10 min-w-0 flex-1 rounded-xl sm:max-w-sm" />
            <div className="ml-auto flex items-center gap-2.5">
              <Skeleton className="hidden h-4 w-32 sm:block" />
              <Skeleton className="size-10 rounded-full" />
            </div>
          </header>
          <main className="space-y-6 px-4 pb-10 pt-4 sm:px-6 lg:px-0 lg:pt-2">
            <div className="space-y-2">
              <Skeleton className="h-9 w-48" />
              <Skeleton className="h-5 w-72 max-w-full" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-52 rounded-2xl" />
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
