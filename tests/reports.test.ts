import { describe, expect, it } from "vitest";
import { REPORT_CATEGORIES, REPORT_MESSAGE_MAX, reportError, reportLabel, validateReport } from "../src/lib/reports";

describe("report categories", () => {
  it("has the same ids as the database check constraint", () => {
    expect(REPORT_CATEGORIES.map((c) => c.id)).toEqual([
      "wrong_answer", "wrong_explanation", "wrong_question", "wrong_option", "typo", "image", "other",
    ]);
  });

  it("only the answer and the explanation need the solution to be visible", () => {
    expect(REPORT_CATEGORIES.filter((c) => c.needsSolution).map((c) => c.id)).toEqual(["wrong_answer", "wrong_explanation"]);
  });

  it("labels an id, and falls back to the id itself", () => {
    expect(reportLabel("typo")).toBe("Typo or formatting problem");
    expect(reportLabel("something_new")).toBe("something_new");
  });
});

describe("validateReport", () => {
  it("asks for a category", () => {
    expect(validateReport(null, "")).toMatch(/choose/i);
  });

  it("accepts a category without details, except 'other'", () => {
    expect(validateReport("typo", "")).toBeNull();
    expect(validateReport("other", "   ")).toMatch(/describe/i);
    expect(validateReport("other", "The image is blurry")).toBeNull();
  });

  it("limits the details", () => {
    expect(validateReport("typo", "x".repeat(REPORT_MESSAGE_MAX))).toBeNull();
    expect(validateReport("typo", "x".repeat(REPORT_MESSAGE_MAX + 1))).toMatch(/under/);
  });
});

describe("reportError", () => {
  it("explains the daily limit", () => {
    expect(reportError({ code: "54000", message: "too many reports today" })).toMatch(/tomorrow/);
  });

  it("explains a report about the answer during a running exam", () => {
    expect(reportError({ code: "42501", message: "the answer can be reported after the exam" })).toMatch(/after the exam is submitted/);
  });

  it("never shows the database's own wording", () => {
    expect(reportError({ code: "XX000", message: 'relation "public.secret" does not exist' })).toBe("Could not send the report. Please try again.");
  });
});
