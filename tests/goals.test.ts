import { describe, expect, it } from "vitest";
import {
  GOAL_ERRORS, countdownLabel, daysBetween, goalErrorCode, isCalendarDate, isValidTimeZone, paceHint, parseGoalInput,
  streakLabel, todayIn, todayLabel, todayPercent,
} from "../src/lib/goals";

// 2026-12-02 17:30 UTC is already 2026-12-03 00:30 in Vietnam (UTC+7).
const NOW = new Date("2026-12-02T17:30:00Z");
const base = { examId: "e1", examDate: "", dailyTarget: "20", timeZone: "Asia/Ho_Chi_Minh" };

describe("dates", () => {
  it("knows real calendar dates", () => {
    expect(isCalendarDate("2027-02-28")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    for (const s of ["2027-02-30", "2027-13-01", "2027-1-1", "", "tomorrow", "2027-02-28T00:00"]) expect(isCalendarDate(s)).toBe(false);
  });
  it("counts whole days, also across a month and a leap day", () => {
    expect(daysBetween("2026-12-02", "2026-12-02")).toBe(0);
    expect(daysBetween("2026-12-02", "2027-01-01")).toBe(30);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-12-03", "2026-12-02")).toBe(-1);
  });
  it("reads today in the person's time zone, not UTC", () => {
    expect(todayIn("UTC", NOW)).toBe("2026-12-02");
    expect(todayIn("Asia/Ho_Chi_Minh", NOW)).toBe("2026-12-03");
    expect(todayIn("America/Los_Angeles", NOW)).toBe("2026-12-02");
  });
  it("checks time zone names", () => {
    expect(isValidTimeZone("Asia/Ho_Chi_Minh")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

describe("parseGoalInput", () => {
  it("accepts a goal without a date", () => {
    expect(parseGoalInput(base, NOW)).toEqual({ ok: true, goal: { examId: "e1", examDate: null, dailyTarget: 20, timeZone: "Asia/Ho_Chi_Minh" } });
  });
  it("accepts today (in the person's own time zone) and a date up to three years ahead", () => {
    expect(parseGoalInput({ ...base, examDate: "2026-12-03" }, NOW).ok).toBe(true); // "today" in Vietnam
    expect(parseGoalInput({ ...base, examDate: "2029-12-02" }, NOW).ok).toBe(true);
  });
  it("refuses yesterday, a date too far away and dates that do not exist", () => {
    expect(parseGoalInput({ ...base, examDate: "2026-12-02" }, NOW)).toEqual({ ok: false, error: "date" }); // yesterday in Vietnam
    expect(parseGoalInput({ ...base, examDate: "2031-01-01" }, NOW)).toEqual({ ok: false, error: "date" });
    expect(parseGoalInput({ ...base, examDate: "2027-02-30" }, NOW)).toEqual({ ok: false, error: "date" });
  });
  it("accepts targets from 1 to 500 only, whole numbers only", () => {
    expect(parseGoalInput({ ...base, dailyTarget: "1" }, NOW).ok).toBe(true);
    expect(parseGoalInput({ ...base, dailyTarget: " 500 " }, NOW).ok).toBe(true);
    for (const t of ["0", "501", "-3", "2.5", "", "abc", "1e2", "99999"]) {
      expect(parseGoalInput({ ...base, dailyTarget: t }, NOW)).toEqual({ ok: false, error: "target" });
    }
  });
  it("refuses an unknown time zone and a missing exam", () => {
    expect(parseGoalInput({ ...base, timeZone: "Nowhere/Land" }, NOW)).toEqual({ ok: false, error: "timezone" });
    expect(parseGoalInput({ ...base, examId: "" }, NOW)).toEqual({ ok: false, error: "access" });
  });
});

describe("goalErrorCode", () => {
  it("maps the database messages to codes that all have a sentence", () => {
    const cases: [string, keyof typeof GOAL_ERRORS][] = [
      ["not signed in", "signin"], ["no access to this exam", "access"], ["invalid daily target", "target"],
      ["invalid exam date", "date"], ["invalid time zone", "timezone"], ["too many goals", "limit"], ["boom", "generic"],
    ];
    for (const [message, code] of cases) {
      expect(goalErrorCode(message)).toBe(code);
      expect(GOAL_ERRORS[code].length).toBeGreaterThan(10);
    }
    expect(goalErrorCode(undefined)).toBe("generic");
  });
});

describe("wording", () => {
  it("counts down", () => {
    expect(countdownLabel(null)).toBe("No exam date set");
    expect(countdownLabel(-2)).toBe("Exam date has passed");
    expect(countdownLabel(0)).toBe("Exam day is today");
    expect(countdownLabel(1)).toBe("1 day to go");
    expect(countdownLabel(30)).toBe("30 days to go");
  });
  it("describes the streak", () => {
    expect(streakLabel(0)).toBe("No streak yet");
    expect(streakLabel(1)).toBe("1 day in a row");
    expect(streakLabel(12)).toBe("12 days in a row");
  });
  it("describes today's progress", () => {
    expect(todayLabel(0, 20)).toBe("20 questions to go today");
    expect(todayLabel(19, 20)).toBe("1 question to go today");
    expect(todayLabel(20, 20)).toBe("Goal reached");
    expect(todayLabel(25, 20)).toBe("Goal reached, +5 extra");
  });
  it("keeps the bar between 0 and 100", () => {
    expect(todayPercent(0, 20)).toBe(0);
    expect(todayPercent(5, 20)).toBe(25);
    expect(todayPercent(40, 20)).toBe(100);
    expect(todayPercent(3, 0)).toBe(0);
  });
});

describe("paceHint", () => {
  const g = { remaining: 300, per_day_needed: 10, daily_target: 20, days_left: 30 };
  it("says the target is enough", () => {
    expect(paceHint(g)).toContain("At 20 a day");
  });
  it("says what is needed when the target is too low", () => {
    expect(paceHint({ ...g, daily_target: 5 })).toContain("you need 10 a day");
  });
  it("has nothing to say without an exam date or after it", () => {
    expect(paceHint({ ...g, per_day_needed: null, days_left: null })).toBeNull();
    expect(paceHint({ ...g, per_day_needed: null, days_left: -3 })).toBeNull();
  });
  it("congratulates when everything has been answered, with or without a date", () => {
    expect(paceHint({ ...g, remaining: 0 })).toContain("answered every question");
    expect(paceHint({ ...g, remaining: 0, per_day_needed: null, days_left: null })).toContain("answered every question");
  });
  it("uses the singular for one question", () => {
    expect(paceHint({ ...g, remaining: 1, per_day_needed: 1, daily_target: 3 })).toContain("all 1 question you");
  });
});
