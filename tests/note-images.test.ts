import { describe, expect, it } from "vitest";
import { insertImageLine } from "@/lib/images";
import { noteToPlainText, parseNote } from "@/lib/note-markdown";

const URL_OK = "https://x.supabase.co/storage/v1/object/public/question-note-images/u/2026/12/a.webp";

describe("pictures in a note", () => {
  it("reads an image, and not as a link with a stray !", () => {
    expect(parseNote(`see ![a diagram](${URL_OK})`)).toEqual([
      { type: "p", lines: [[{ type: "text", text: "see " }, { type: "image", src: URL_OK, alt: "a diagram" }]] },
    ]);
  });

  it("leaves anything that is not an http address as typed", () => {
    for (const note of ["![x](javascript:alert(1))", "![x](data:image/png;base64,AAAA)"]) {
      expect(JSON.stringify(parseNote(note))).not.toContain('"image"');
    }
  });

  it("is its description in plain text and inside a link", () => {
    expect(noteToPlainText(`![a diagram](${URL_OK})`)).toBe("a diagram");
    expect(JSON.stringify(parseNote(`[![a diagram](${URL_OK})](https://example.com)`))).not.toContain('"image"');
  });

  it("is put on a line of its own where the cursor is", () => {
    expect(insertImageLine("", 0, "![i](u)")).toEqual({ text: "![i](u)\n", caret: 8 });
    expect(insertImageLine("abcd", 2, "![i](u)")).toEqual({ text: "ab\n![i](u)\ncd", caret: 11 });
    expect(insertImageLine("ab\ncd", 3, "![i](u)")).toEqual({ text: "ab\n![i](u)\ncd", caret: 11 });
    expect(insertImageLine("ab\ncd", 2, "![i](u)")).toEqual({ text: "ab\n![i](u)\ncd", caret: 11 });
  });
});
