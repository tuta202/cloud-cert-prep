import { cn } from "@/lib/cn";

/** Soft grey tile with a big number, as used in the statistics row. */
export function StatTile({ label, value, tone, className }: { label: string; value: string; tone?: string; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-surface-2 p-4", className)}>
      <dd className={cn("text-3xl font-semibold tracking-tight tabular-nums", tone)}>{value}</dd>
      <dt className="mt-1 text-label text-fg-muted">{label}</dt>
    </div>
  );
}
