import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCheck, IconFlame } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { countdownLabel, paceHint, streakLabel, todayLabel, todayPercent, type Goal } from "@/lib/goals";

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

/** One exam's goal: countdown, today's progress against the daily target, the streak and the last seven days. */
export function GoalCard({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const done = goal.today >= goal.daily_target;
  const pct = todayPercent(goal.today, goal.daily_target);
  const hint = paceHint(goal);
  const passed = goal.days_left !== null && goal.days_left < 0;

  return (
    <Card className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-card font-semibold" title={goal.exam_title}>{goal.exam_title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-label text-fg-muted">
            <Badge tone={passed ? "warning" : goal.days_left !== null && goal.days_left <= 7 ? "danger" : "brand"}>{countdownLabel(goal.days_left)}</Badge>
            {goal.exam_date && !passed && <span>{new Date(`${goal.exam_date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</span>}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit the goal for ${goal.exam_title}`}>Edit</Button>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {goal.today}<span className="text-card font-medium text-fg-muted"> / {goal.daily_target}</span>
          </p>
          <p className={cn("flex items-center gap-1 text-meta font-medium", done ? "text-success-fg" : "text-fg-muted")}>
            {done && <IconCheck className="size-4" />}
            {todayLabel(goal.today, goal.daily_target)}
          </p>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"
          role="progressbar" aria-valuemin={0} aria-valuemax={goal.daily_target} aria-valuenow={Math.min(goal.today, goal.daily_target)}
          aria-label={`Questions answered today: ${goal.today} of ${goal.daily_target}`}
        >
          <div className={cn("h-full rounded-full transition-[width] duration-300", done ? "bg-success-solid" : "bg-brand")} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div>
        <p className={cn("flex items-center gap-1.5 text-meta font-medium", goal.streak > 0 ? "text-fg" : "text-fg-muted")}>
          <IconFlame className={cn("size-4", goal.streak > 0 && "text-warning-fg")} />
          {streakLabel(goal.streak)}
        </p>
        {/* Seven equal columns across the card. A day shows a tick when the target was reached, the number of answers when it was
            not, and a dashed empty circle when there were none. Today is marked by a ring and the word "Today". */}
        <ol className="mt-3 grid grid-cols-7 gap-1" aria-label="Last 7 days">
          {goal.last7.map((d, i) => {
            const isToday = i === goal.last7.length - 1;
            const what = d.met ? "target reached" : d.n > 0 ? `${d.n} answered` : "no answers";
            return (
              <li key={d.day} title={`${longDay(d.day)}: ${what}`} className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-meta font-semibold tabular-nums",
                    d.met
                      ? "bg-success-solid text-white"
                      : d.n > 0
                        ? "bg-brand-subtle text-brand-fg"
                        : "border border-dashed border-fg-subtle/60 text-fg-subtle",
                    isToday && "ring-2 ring-brand/40 ring-offset-2 ring-offset-surface",
                  )}
                >
                  {d.met ? <IconCheck className="size-4" /> : d.n > 0 ? d.n : null}
                </span>
                <span className={cn("text-label leading-none", isToday ? "font-semibold text-fg" : "text-fg-muted")} aria-hidden>
                  {isToday ? "Today" : weekday(d.day)}
                </span>
                <span className="sr-only">{longDay(d.day)}: {what}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {hint && <p className="text-label text-fg-muted">{hint}</p>}
    </Card>
  );
}
