/**
 * Study goals: the rules for the goal form and the wording of the goal cards. Pure functions (no database, no React), so they can be
 * tested. The database enforces the same limits (set_exam_goal in 20261205000100_study_goals.sql); this file only gives friendlier answers sooner.
 */

export const MIN_DAILY_TARGET = 1;
export const MAX_DAILY_TARGET = 500;
export const DEFAULT_DAILY_TARGET = 20;
export const MAX_GOALS = 5;
/** An exam date may be at most this many days ahead (three years, as in the database). */
export const MAX_DAYS_AHEAD = 1095;

export type GoalDay = { day: string; n: number; met: boolean };
export type Goal = {
  exam_id: string;
  exam_title: string;
  exam_date: string | null;
  /** days from today to the exam in the goal's time zone; null without a date, negative once it has passed */
  days_left: number | null;
  daily_target: number;
  timezone: string;
  /** questions answered today */
  today: number;
  /** days in a row on which the target was reached (today counts once it is reached) */
  streak: number;
  last7: GoalDay[];
  /** usable questions not answered yet */
  remaining: number;
  /** questions a day needed to answer every remaining one by the exam; null without a date or after it */
  per_day_needed: number | null;
};

/** Every message the goal actions can show. The server sends a code, the page looks the sentence up (nobody can inject text). */
export const GOAL_ERRORS = {
  signin: "Your session has ended. Please sign in again.",
  access: "You do not have access to that exam.",
  target: `The daily target must be a whole number from ${MIN_DAILY_TARGET} to ${MAX_DAILY_TARGET}.`,
  date: "The exam date must be a real date from today to three years ahead, or empty.",
  timezone: "Your time zone could not be read. Reload the page and try again.",
  limit: `You can have up to ${MAX_GOALS} goals. Delete one first.`,
  generic: "Something went wrong. Please try again.",
} as const;
export type GoalErrorCode = keyof typeof GOAL_ERRORS;

/** Maps the message of a database error to one of the codes above. */
export function goalErrorCode(message?: string): GoalErrorCode {
  const m = message ?? "";
  if (/not signed in/i.test(m)) return "signin";
  if (/no access/i.test(m)) return "access";
  if (/daily target/i.test(m)) return "target";
  if (/exam date/i.test(m)) return "date";
  if (/time zone/i.test(m)) return "timezone";
  if (/too many goals/i.test(m)) return "limit";
  return "generic";
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** true for a real calendar date written YYYY-MM-DD (2027-02-30 is not one). */
export function isCalendarDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Whole days from one YYYY-MM-DD to another (b - a). */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Today's date (YYYY-MM-DD) as the wall clock reads in the given time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type GoalInput = { examId: string; examDate: string; dailyTarget: string; timeZone: string };
export type ParsedGoal = { examId: string; examDate: string | null; dailyTarget: number; timeZone: string };

/** Checks the raw form values. `examDate` empty means "no date yet". */
export function parseGoalInput(input: GoalInput, now: Date = new Date()): { ok: true; goal: ParsedGoal } | { ok: false; error: GoalErrorCode } {
  if (!input.examId) return { ok: false, error: "access" };
  if (!isValidTimeZone(input.timeZone)) return { ok: false, error: "timezone" };

  const raw = input.dailyTarget.trim();
  const target = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(target) || target < MIN_DAILY_TARGET || target > MAX_DAILY_TARGET) return { ok: false, error: "target" };

  const date = input.examDate.trim();
  if (date) {
    if (!isCalendarDate(date)) return { ok: false, error: "date" };
    const ahead = daysBetween(todayIn(input.timeZone, now), date);
    if (ahead < 0 || ahead > MAX_DAYS_AHEAD) return { ok: false, error: "date" };
  }
  return { ok: true, goal: { examId: input.examId, examDate: date || null, dailyTarget: target, timeZone: input.timeZone } };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "12 days to go", "Exam day is today", "Exam date has passed", "No exam date set". */
export function countdownLabel(daysLeft: number | null): string {
  if (daysLeft === null) return "No exam date set";
  if (daysLeft < 0) return "Exam date has passed";
  if (daysLeft === 0) return "Exam day is today";
  return `${plural(daysLeft, "day", "days")} to go`;
}

export function streakLabel(streak: number): string {
  return streak <= 0 ? "No streak yet" : `${plural(streak, "day", "days")} in a row`;
}

/** What today's progress means: "Goal reached" or how many questions are still missing. */
export function todayLabel(today: number, target: number): string {
  if (today >= target) return today > target ? `Goal reached, +${today - target} extra` : "Goal reached";
  return `${plural(target - today, "question", "questions")} to go today`;
}

/** Width of the progress bar, 0 to 100. */
export function todayPercent(today: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((today / target) * 100));
}

/** Whether the daily target is enough to meet every remaining question before the exam, in one sentence. null when there is nothing to say. */
export function paceHint(g: Pick<Goal, "remaining" | "per_day_needed" | "daily_target" | "days_left">): string | null {
  if (g.remaining === 0) return "You have answered every question at least once. Use the time to repeat the ones you got wrong.";
  if (g.per_day_needed === null || g.days_left === null) return null;
  const left = plural(g.remaining, "question", "questions");
  if (g.daily_target >= g.per_day_needed) return `At ${g.daily_target} a day you will see all ${left} you have not answered yet before the exam.`;
  return `To see the ${left} you have not answered yet before the exam you need ${g.per_day_needed} a day; your target is ${g.daily_target}.`;
}
