import { describe, expect, it } from "vitest";
import { clampPage, offsetOf, pageCount, pageWindow, parsePage } from "../src/lib/paging";
import { reviewHref, reviewProblems, safeReviewReturn } from "../src/lib/review-queue";

describe("parsePage", () => {
  it("reads a whole number from 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "9"])).toBe(2);
  });
  it("treats anything else as page 1", () => {
    for (const v of [undefined, "", "0", "-2", "1.5", "abc", "1e3x", "999999999"]) expect(parsePage(v)).toBe(1);
  });
});

describe("page maths", () => {
  it("counts pages, at least one", () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
    expect(pageCount(772, 25)).toBe(31);
  });
  it("clamps a page past the end", () => {
    expect(clampPage(40, 31)).toBe(31);
    expect(clampPage(0, 31)).toBe(1);
    expect(clampPage(5, 31)).toBe(5);
  });
  it("gives the row offset", () => {
    expect(offsetOf(1, 25)).toBe(0);
    expect(offsetOf(3, 25)).toBe(50);
  });
});

describe("review queue", () => {
  it("builds links without defaults", () => {
    expect(reviewHref(null)).toBe("/admin/review");
    expect(reviewHref("CLF-C02")).toBe("/admin/review?exam=CLF-C02");
    expect(reviewHref("CLF-C02", 3)).toBe("/admin/review?exam=CLF-C02&page=3");
    expect(reviewHref(null, 2)).toBe("/admin/review?page=2");
  });

  it("accepts only a review-queue path to return to", () => {
    expect(safeReviewReturn("/admin/review")).toBe("/admin/review");
    expect(safeReviewReturn("/admin/review?exam=CLF-C02&page=3")).toBe("/admin/review?exam=CLF-C02&page=3");
    for (const bad of ["", null, undefined, "https://evil.test", "//evil.test", "/admin/users", "/admin/review/../users", "/admin/review?x=<script>", "/admin/reviewer", "/admin/review?a=b#c"]) {
      expect(safeReviewReturn(bad)).toBeNull();
    }
  });

  it("names what is wrong with a hidden question", () => {
    expect(reviewProblems({ question_text: "Q", options: ["only one"], correct_answers: ["A"] })).toContain("only 1 option(s)");
    expect(reviewProblems({ question_text: "Q", options: ["a", "b"], correct_answers: [] })).toContain("no correct answer");
    expect(reviewProblems({ question_text: "  ", options: ["a", "b"], correct_answers: ["A"] })[0]).toBe("the question text is empty");
    expect(reviewProblems({ question_text: "Q", options: ["a", "b"], correct_answers: ["B"] })).toEqual([]);
  });
});

describe("pageWindow", () => {
  it("shows every page when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("keeps the ends and the neighbours, with gaps", () => {
    expect(pageWindow(1, 31)).toEqual([1, 2, 3, 4, null, 31]);
    expect(pageWindow(10, 31)).toEqual([1, null, 9, 10, 11, null, 31]);
    expect(pageWindow(31, 31)).toEqual([1, null, 28, 29, 30, 31]);
  });
  it("fills a gap of one page instead of showing an ellipsis", () => {
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, null, 20]);
    expect(pageWindow(6, 20)).toEqual([1, null, 5, 6, 7, null, 20]);
    expect(pageWindow(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
  });
  it("never repeats or leaves the range", () => {
    for (let pages = 1; pages <= 40; pages++) {
      for (let page = 1; page <= pages; page++) {
        const nums = pageWindow(page, pages).filter((n): n is number => n !== null);
        expect(new Set(nums).size).toBe(nums.length);
        expect(nums).toContain(page);
        expect(Math.min(...nums)).toBe(1);
        expect(Math.max(...nums)).toBe(pages);
      }
    }
  });
});
