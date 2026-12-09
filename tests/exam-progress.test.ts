import { describe, expect, it } from "vitest";
import { clock, examPace, examProgress } from "../src/lib/exam-progress";

describe("examProgress", () => {
  const ids = ["a", "b", "c", "d"];
  it("counts answers and lists what needs another look, in exam order", () => {
    const p = examProgress({
      questionIds: ids,
      answers: { a: { selected: ["A"], isCorrect: null }, b: { selected: ["B"], isCorrect: null }, d: { selected: [], isCorrect: null } },
      answerCounts: { a: 1, b: 2 },
      flagged: new Set(["c"]),
      live: true,
    });
    expect(p.answeredCount).toBe(2);
    expect(p.unansweredAt).toEqual([2, 3]);
    expect(p.incompleteAt).toEqual([1]);
    expect(p.flaggedAt).toEqual([2]);
  });

  it("in practice, only checked answers count, and correct ones are counted apart", () => {
    const p = examProgress({
      questionIds: ids,
      answers: { a: { selected: ["A"], isCorrect: true }, b: { selected: ["B"], isCorrect: false }, c: { selected: ["C"], isCorrect: null } },
      answerCounts: {},
      flagged: new Set(),
      live: false,
    });
    expect(p.answeredCount).toBe(2);
    expect(p.correctCount).toBe(1);
  });
});

describe("examPace", () => {
  it("says nothing before the clock runs", () => {
    expect(examPace({ remaining: null, durationSec: 3600, answeredCount: 0, total: 10 })).toEqual({ perQuestion: null, pace: null });
  });
  it("compares the share answered with the share of time used", () => {
    expect(examPace({ remaining: 1800, durationSec: 3600, answeredCount: 6, total: 10 })).toEqual({ perQuestion: 450, pace: "ahead" });
    expect(examPace({ remaining: 1800, durationSec: 3600, answeredCount: 5, total: 10 }).pace).toBe("on");
    expect(examPace({ remaining: 1800, durationSec: 3600, answeredCount: 3, total: 10 }).pace).toBe("behind");
  });
});

describe("clock", () => {
  it("shows minutes and seconds, and hours only when there are some", () => {
    expect(clock(65)).toBe("01:05");
    expect(clock(3725)).toBe("1:02:05");
  });
});
