import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SourceFile, buildRows } from "../scripts/lib/questions";
import { CATALOG } from "../scripts/lib/catalog";

const make = (q: Partial<{ id: string; question_number: number; question_text: string; options: string[]; correct_answers: string[]; explanation: string }>[]) =>
  SourceFile.parse(q.map((x, i) => ({ id: `id${i}`, question_number: i + 1, question_text: "Q", options: ["a", "b", "c", "d"], correct_answers: ["A"], explanation: "e", ...x })));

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

  it("orders by question_number but numbers from 1", () => {
    const { rows } = buildRows(make([{ id: "b", question_number: 9 }, { id: "a", question_number: 4 }]));
    expect(rows.map((r) => [r.source_id, r.number])).toEqual([["a", 1], ["b", 2]]);
  });

  it("accepts grouped (hotspot / drag-drop) questions and keeps their answers as written", () => {
    const { rows, issues } = buildRows(
      make([{ options: ["group1:Statement one. | Yes, No", "group2:Statement two. | Yes, No"], correct_answers: ["group2:Yes", "group1:No"] }]),
    );
    expect(issues).toEqual([]);
    expect(rows[0].needs_review).toBe(false);
    expect(rows[0].correct_answers).toEqual(["group1:No", "group2:Yes"]);
  });

  it("flags grouped questions whose answers do not match their rows", () => {
    const opts = ["group1:A | Yes, No", "group2:B | Yes, No"];
    const { rows } = buildRows(
      make([
        { options: opts, correct_answers: ["group1:No"] }, // row 2 missing
        { options: opts, correct_answers: ["group1:No", "group2:Maybe"] }, // not one of the choices
        { options: opts, correct_answers: ["B"] }, // letter answer on a grouped question
      ]),
    );
    expect(rows.map((r) => r.needs_review)).toEqual([true, true, true]);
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
    expect(buildRows(make([{ explanation: "changed" }])).rows[0].content_hash).not.toBe(a);
  });
});

describe("catalog", () => {
  it("has unique exam codes and a known vendor slug for every entry", () => {
    const entries = Object.values(CATALOG);
    expect(new Set(entries.map((e) => e.code)).size).toBe(entries.length);
    expect(entries.every((e) => /^[a-z0-9-]{2,32}$/.test(e.provider))).toBe(true);
  });
});

// The JSON banks are git-ignored and live outside the repo (../data), so these only run where they exist.
const DATA = "../data";
describe.skipIf(!existsSync(`${DATA}/professional-cloud-architect.json`))("local question banks", () => {
  const load = (slug: string) => buildRows(SourceFile.parse(JSON.parse(readFileSync(`${DATA}/${slug}.json`, "utf8"))));

  it("every bank file with questions is in the catalog", () => {
    const files = readdirSync(DATA).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    const missing = files.filter((f) => !CATALOG[f] && load(f).rows.some((r) => !r.needs_review));
    expect(missing).toEqual([]);
  });

  it("AWS SAA-C03: every question usable, ids unique", () => {
    const { rows } = load("aws-certified-solutions-architect-associate-saa-c03");
    expect(rows.length).toBeGreaterThan(1000);
    expect(rows.filter((r) => r.needs_review)).toHaveLength(0);
    expect(new Set(rows.map((r) => r.source_id)).size).toBe(rows.length);
  });
});
