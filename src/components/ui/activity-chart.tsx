import { smoothPath } from "@/lib/smooth-path";

export type ChartPoint = { label: string; value: number };

export function ActivityChart({ points, summary }: { points: ChartPoint[]; summary: string }) {
  const W = 400, H = 150, padX = 8, top = 14, bottom = 10;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = (W - padX * 2) / Math.max(1, points.length - 1);
  const xy: [number, number][] = points.map((p, i) => [padX + i * step, top + (1 - p.value / max) * (H - top - bottom)]);
  const line = smoothPath(xy);
  const last = xy[xy.length - 1];
  const ticks = [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={summary}>
        <defs>
          <linearGradient id="activity-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={padX} x2={W - padX} y1={top + f * (H - top - bottom)} y2={top + f * (H - top - bottom)} stroke="var(--border-subtle)" strokeDasharray="3 4" />
        ))}
        {line && <path d={`${line} L ${last[0]} ${H - bottom} L ${xy[0][0]} ${H - bottom} Z`} fill="url(#activity-fill)" />}
        {line && <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        {last && <circle cx={last[0]} cy={last[1]} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />}
      </svg>
      <figcaption className="mt-2 flex justify-between text-label text-fg-muted" aria-hidden>
        {ticks.map((t, i) => (
          <span key={`${t}-${i}`}>{points[t]?.label}</span>
        ))}
      </figcaption>
    </figure>
  );
}
