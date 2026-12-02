import { describe, expect, it } from "vitest";
import { NOTES_PER_PAGE, examNotesHref, notesLabel, plainText } from "../src/lib/my-notes";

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
