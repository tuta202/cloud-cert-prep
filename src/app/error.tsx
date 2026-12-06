"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-meta text-fg-muted">{error.message || "An unexpected error occurred."}</p>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/dashboard" className={buttonClass({ variant: "secondary" })}>
          Dashboard
        </Link>
      </div>
    </div>
  );
}
