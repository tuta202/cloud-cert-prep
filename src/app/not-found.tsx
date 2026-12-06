import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-label font-semibold uppercase tracking-wide text-brand-fg">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-meta text-fg-muted">It may have been removed, or it belongs to another account.</p>
      <Link href="/dashboard" className={buttonClass({ size: "lg" })}>
        Back to dashboard
      </Link>
    </div>
  );
}
