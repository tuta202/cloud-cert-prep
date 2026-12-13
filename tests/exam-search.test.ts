import { describe, expect, it } from "vitest";
import { matchesExam } from "@/lib/exam-search";

const saa = { title: "AWS Certified Solutions Architect – Associate", code: "SAA-C03" };

describe("matchesExam", () => {
  it("finds by words of the title, in any order and case", () => {
    expect(matchesExam("architect solutions", saa, "AWS")).toBe(true);
    expect(matchesExam("professional", saa, "AWS")).toBe(false);
  });
  it("finds by code, with or without dashes, and by vendor", () => {
    expect(matchesExam("saa-c03", saa, "AWS")).toBe(true);
    expect(matchesExam("saac03", saa, "AWS")).toBe(true);
    expect(matchesExam("google", { title: "Cloud Architect", code: "PCA" }, "Google Cloud")).toBe(true);
  });
  it("ignores accents and matches everything when empty", () => {
    expect(matchesExam("kien truc", { title: "Kiến trúc đám mây", code: "X" }, "")).toBe(true);
    expect(matchesExam("dam may", { title: "Kiến trúc đám mây", code: "X" }, "")).toBe(true);
    expect(matchesExam("   ", saa, "AWS")).toBe(true);
  });
});
