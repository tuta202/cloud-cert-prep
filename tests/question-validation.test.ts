import { describe, expect, it } from "vitest";
import { clean, hasLetterPrefixes, prepareQuestion } from "../src/lib/question-validation";

const base = { question_text: "Q", options: ["A. one", "B. two", "C. three"], correct_answers: ["B"], explanation: "why" };

describe("prepareQuestion", () => {
  it("accepts an ordinary question and normalises its answers", () => {
    const q = prepareQuestion({ ...base, correct_answers: ["c", " a ", "a"] });
    expect(q.problems).toEqual([]);
    expect(q.correct_answers).toEqual(["A", "C"]);
  });

  it("cleans text and replaces non-breaking spaces", () => {
    const q = prepareQuestion({ question_text: "  a b  ", options: ["x y", "z"], correct_answers: ["A"], explanation: " e " });
    expect(q.question_text).toBe("a b");
    expect(q.options[0]).toBe("x y");
    expect(q.explanation).toBe("e");
  });

  it("reports too few options, no answer, and an answer outside the options", () => {
    expect(prepareQuestion({ ...base, options: ["only"] }).problems).toContain("only 1 option(s)");
    expect(prepareQuestion({ ...base, correct_answers: [] }).problems).toContain("no correct answer");
    expect(prepareQuestion({ ...base, correct_answers: ["D"] }).problems[0]).toMatch(/outside 3 options/);
    expect(prepareQuestion({ ...base, correct_answers: ["AB"] }).problems[0]).toMatch(/outside/);
  });

  it("accepts grouped questions with one answer per row", () => {
    const q = prepareQuestion({
      question_text: "Q",
      options: ["group1:One | Yes, No", "group2:Two | Yes, No"],
      correct_answers: ["group2:Yes", "group1:No"],
    });
    expect(q.problems).toEqual([]);
    expect(q.correct_answers).toEqual(["group1:No", "group2:Yes"]);
  });

  it("rejects grouped answers that miss a row, are not a choice, or are letters", () => {
    const options = ["group1:One | Yes, No", "group2:Two | Yes, No"];
    expect(prepareQuestion({ question_text: "Q", options, correct_answers: ["group1:No"] }).problems).toEqual(["grouped answer does not cover every row"]);
    expect(prepareQuestion({ question_text: "Q", options, correct_answers: ["group1:No", "group2:Maybe"] }).problems).toEqual(["grouped answer is not one of the choices"]);
    expect(prepareQuestion({ question_text: "Q", options, correct_answers: ["B"] }).problems).toEqual(["malformed grouped answer"]);
  });
});

describe("letter prefixes", () => {
  it("is true only when every option starts with its own letter", () => {
    expect(hasLetterPrefixes(["A. one", "B. two"])).toBe(true);
    expect(hasLetterPrefixes(["A. one", "two"])).toBe(false);
    expect(hasLetterPrefixes([])).toBe(false);
  });

  it("clean leaves other characters alone", () => {
    expect(clean(" a  ")).toBe("a");
  });
});
