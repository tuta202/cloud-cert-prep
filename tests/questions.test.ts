import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SourceFile, buildRows } from "../scripts/lib/questions";

const make = (q: Partial<{ id: string; question_text: string; options: string[]; correct_answers: string[]; explanation_fallback: string }>[]) =>
  SourceFile.parse({ exam: { code: "T", title: "Test" }, questions: q.map((x, i) => ({ id: `id${i}`, question_text: "Q", options: ["a", "b", "c", "d"], correct_answers: ["A"], explanation_fallback: "e", ...x })) });

describe("buildRows", () => {
  it("numbers questions from 1 and normalises answers", () => {
    const { rows, issues } = buildRows(make([{ correct_answers: ["c", "a", "a"] }, {}]));
    expect(rows.map((r) => r.number)).toEqual([1, 2]);
    expect(rows[0].correct_answers).toEqual(["A", "C"]);
    expect(issues).toEqual([]);
  });

  it("flags questions with no options, no answer, or an answer outside the options", () => {
    const { rows, issues } = buildRows(make([{ options: [] }, { correct_answers: [] }, { correct_answers: ["E"] }, { correct_answers: ["D"] }]));
    expect(rows.map((r) => r.needs_review)).toEqual([true, true, true, false]);
    expect(issues).toHaveLength(3);
  });

  it("flags duplicate ids", () => {
    const { rows } = buildRows(make([{ id: "x" }, { id: "x" }]));
    expect(rows.map((r) => r.needs_review)).toEqual([false, true]);
  });

  it("replaces non-breaking spaces and trims text", () => {
    const { rows } = buildRows(make([{ question_text: "  a b  ", options: ["x y", "z"] }]));
    expect(rows[0].question_text).toBe("a b");
    expect(rows[0].options[0]).toBe("x y");
  });

  it("hash changes with content and is stable otherwise", () => {
    const a = buildRows(make([{}])).rows[0].content_hash;
    expect(buildRows(make([{}])).rows[0].content_hash).toBe(a);
    expect(buildRows(make([{ explanation_fallback: "changed" }])).rows[0].content_hash).not.toBe(a);
  });
});

const hasBanks = existsSync("data/gcp/pca.json") && existsSync("data/aws/saa-c03.json");

// The JSON banks are git-ignored, so these only run where the files exist.
describe.skipIf(!hasBanks)("local question banks", () => {
  const load = (f: string) => buildRows(SourceFile.parse(JSON.parse(readFileSync(f, "utf8"))));

  it("GCP PCA: 361 questions, only the 9 known option-less ones are flagged", () => {
    const { rows, issues } = load("data/gcp/pca.json");
    expect(rows).toHaveLength(361);
    expect(rows.filter((r) => r.needs_review)).toHaveLength(9);
    expect(issues.every((m) => m.includes("0 option"))).toBe(true);
  });

  it("AWS SAA-C03: 1018 questions, none flagged, ids unique", () => {
    const { rows } = load("data/aws/saa-c03.json");
    expect(rows).toHaveLength(1018);
    expect(rows.filter((r) => r.needs_review)).toHaveLength(0);
    expect(new Set(rows.map((r) => r.source_id)).size).toBe(1018);
  });
});
