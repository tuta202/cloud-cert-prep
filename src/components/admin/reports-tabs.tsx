import Link from "next/link";
import { cn } from "@/lib/cn";

const tab = "rounded-lg px-3 py-1.5 text-meta font-medium transition-colors";

/** The three lists an admin works through: reports waiting, reports done, and questions hidden by the import. */
export function ReportsTabs({ active, needsReview }: { active: "open" | "closed" | "review"; needsReview: number }) {
  const item = (id: typeof active, href: string, label: React.ReactNode) => (
    <Link href={href} aria-current={active === id ? "page" : undefined} className={cn(tab, active === id ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
      {label}
    </Link>
  );
  return (
    <nav aria-label="Report lists" className="flex flex-wrap gap-1">
      {item("open", "/admin/reports", "Open")}
      {item("closed", "/admin/reports?status=closed", "Closed")}
      {item("review", "/admin/review", <>Needs review <span className="tabular-nums text-fg-subtle">({needsReview.toLocaleString("en-US")})</span></>)}
    </nav>
  );
}
