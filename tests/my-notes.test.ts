import { describe, expect, it } from "vitest";
import { NOTES_PER_PAGE, examNotesHref, mergeSummaries, notesLabel, parseTab, plainText, termsLabel } from "../src/lib/my-notes";

describe("notesLabel", () => {
  it("uses the singular for one", () => {
    expect(notesLabel(1)).toBe("1 note");
    expect(notesLabel(0)).toBe("0 notes");
    expect(notesLabel(12)).toBe("12 notes");
  });
  it("groups thousands", () => {
    expect(notesLabel(1200)).toBe("1,200 notes");
  });
});

describe("plainText", () => {
  it("drops images and Markdown markers and collapses whitespace", () => {
    expect(plainText("**Which** service\n\n![diagram](https://x/y.png)  is `cheapest`?")).toBe("Which service is cheapest?");
  });
  it("leaves an ordinary sentence alone", () => {
    expect(plainText("A company runs a website.")).toBe("A company runs a website.");
  });
});

describe("examNotesHref", () => {
  it("has one address for page 1", () => {
    expect(examNotesHref("SAA-C03")).toBe("/notes/SAA-C03");
    expect(examNotesHref("SAA-C03", 1)).toBe("/notes/SAA-C03");
  });
  it("adds ?page= from page 2", () => {
    expect(examNotesHref("SAA-C03", 3)).toBe("/notes/SAA-C03?page=3");
  });
  it("escapes characters that are not safe in an address", () => {
    expect(examNotesHref("A+ Core/1")).toBe("/notes/A%2B%20Core%2F1");
  });
});

describe("page size", () => {
  it("is within the database's limit of 50 per page", () => {
    expect(NOTES_PER_PAGE).toBeGreaterThan(0);
    expect(NOTES_PER_PAGE).toBeLessThanOrEqual(50);
  });
});

describe("termsLabel", () => {
  it("uses the singular for one", () => {
    expect(termsLabel(1)).toBe("1 term");
    expect(termsLabel(3)).toBe("3 terms");
  });
});

describe("examNotesHref with a tab", () => {
  it("leaves the notes tab out and names the terms tab", () => {
    expect(examNotesHref("SAA-C03", 1, "notes")).toBe("/notes/SAA-C03");
    expect(examNotesHref("SAA-C03", 1, "terms")).toBe("/notes/SAA-C03?tab=terms");
    expect(examNotesHref("SAA-C03", 2, "terms")).toBe("/notes/SAA-C03?tab=terms&page=2");
  });
});

describe("parseTab", () => {
  it("is notes unless it says terms", () => {
    expect(parseTab(undefined)).toBe("notes");
    expect(parseTab("terms")).toBe("terms");
    expect(parseTab("anything else")).toBe("notes");
  });
});

describe("mergeSummaries", () => {
  const head = (id: string, code: string, last_updated: string) => ({ exam_id: id, code, title: code, provider: "aws", logo_url: null, last_updated });
  const note = (id: string, code: string, count: number, at: string) => ({ ...head(id, code, at), note_count: count });
  const term = (id: string, code: string, count: string, at: string) => ({ ...head(id, code, at), term_count: count });

  it("adds the term count to its exam and sorts by the latest touch", () => {
    const merged = mergeSummaries([note("1", "A", 2, "2026-12-01T00:00:00Z"), note("2", "B", 1, "2026-12-05T00:00:00Z")], [term("1", "A", "4", "2026-12-10T00:00:00Z")]);
    expect(merged.map((e) => [e.code, Number(e.note_count), Number(e.term_count)])).toEqual([["A", 2, 4], ["B", 1, 0]]);
    expect(merged[0].last_updated).toBe("2026-12-10T00:00:00Z");
  });

  it("keeps an exam that has terms and no note at all", () => {
    const merged = mergeSummaries([], [term("9", "Z", "3", "2026-12-02T00:00:00Z")]);
    expect(merged.map((e) => [e.code, Number(e.note_count), Number(e.term_count)])).toEqual([["Z", 0, 3]]);
  });
});
