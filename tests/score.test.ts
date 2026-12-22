import { describe, expect, it } from "vitest";
import { practiceScore } from "@/lib/score";

describe("practiceScore", () => {
  it("is the share of the answered questions that are right", () => {
    expect(practiceScore(1, 3)).toBe(33);
    expect(practiceScore(2, 3)).toBe(67);
    expect(practiceScore(10, 10)).toBe(100);
  });
  it("does not count skipped questions against the person", () => {
    expect(practiceScore(1, 1)).toBe(100);
  });
  it("is 0 when nothing was answered, and never above 100", () => {
    expect(practiceScore(0, 0)).toBe(0);
    expect(practiceScore(5, 0)).toBe(0);
    expect(practiceScore(9, 3)).toBe(100);
  });
});
