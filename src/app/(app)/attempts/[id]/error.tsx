"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

/**
 * Error boundary of the exam screen and the result page. It sits inside the app shell, so the navigation stays and only this
 * page is replaced. `retry()` fetches the page again: the attempt is read from the database, so answers that were already
 * saved are back; an answer chosen in the last moments before the crash may not have reached the server.
 */
export default function AttemptError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">This exam page hit a problem</h1>
      <p className="text-meta text-fg-muted">
        Answers that were already saved are kept. Try again to reload where you were; if the same thing happens, go back to the dashboard and open the exam from there.
      </p>
      {digest ? <p className="text-label text-fg-muted">Error reference: {digest}</p> : null}
      <div className="flex gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/dashboard" className={buttonClass({ variant: "secondary" })}>
          Dashboard
        </Link>
      </div>
    </div>
  );
}
