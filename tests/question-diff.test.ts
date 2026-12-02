import { describe, expect, it } from "vitest";
import { asSnapshot, changedFields, sameContent, type Snapshot } from "../src/lib/question-diff";

const base: Snapshot = { question_text: "Q", options: ["A. one", "B. two"], correct_answers: ["A"], explanation: "why" };

describe("changedFields", () => {
  it("lists nothing when the content is the same", () => {
    expect(changedFields(base, { ...base })).toEqual([]);
    expect(sameContent(base, { ...base, options: [...base.options] })).toBe(true);
  });

  it("lists only the fields that differ, with readable before and after", () => {
    const after: Snapshot = { ...base, options: ["A. one", "B. TWO"], correct_answers: ["B", "A"] };
    expect(changedFields(base, after)).toEqual([
      { field: "options", label: "Options", before: "A. one\nB. two", after: "A. one\nB. TWO" },
      { field: "correct_answers", label: "Correct answer", before: "A", after: "B, A" },
    ]);
  });

  it("notices a changed question and explanation", () => {
    const fields = changedFields(base, { ...base, question_text: "Q2", explanation: "" }).map((c) => c.field);
    expect(fields).toEqual(["question_text", "explanation"]);
  });
});

describe("asSnapshot", () => {
  it("accepts the stored shape and defaults a missing explanation", () => {
    expect(asSnapshot({ question_text: "Q", options: ["a", "b"], correct_answers: ["A"], needs_review: false })).toEqual({
      question_text: "Q", options: ["a", "b"], correct_answers: ["A"], explanation: "",
    });
  });

  it("returns null for anything else", () => {
    expect(asSnapshot(null)).toBeNull();
    expect(asSnapshot("text")).toBeNull();
    expect(asSnapshot({ question_text: "Q", options: "a", correct_answers: [] })).toBeNull();
    expect(asSnapshot({ question_text: 1, options: [], correct_answers: [] })).toBeNull();
  });
});
