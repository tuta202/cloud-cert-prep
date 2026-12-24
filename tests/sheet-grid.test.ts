import { describe, expect, it } from "vitest";
import { gridSize, rowKey } from "@/components/exam-runner/sheet/cells";

describe("the grid of the sheet view", () => {
  it("knows a row by its place, so that another tab or question reuses the cells", () => {
    expect(rowKey({ key: "head" }, 0)).toBe(rowKey({ key: "head" }, 0));
    expect(rowKey({ key: "q" }, 1)).toBe(rowKey({ key: "5b1c-question-id" }, 1));
    expect(rowKey({ key: "gap1" }, 2)).toBe(rowKey({ key: "" }, 2));
  });
  it("keeps the note's own row when rows are added above it", () => {
    expect(rowKey({ key: "note" }, 12)).toBe(rowKey({ key: "note" }, 14));
  });
  it("has room for the whole list, and the same number of rows on both tabs", () => {
    expect(gridSize(10)).toBe(60);
    expect(gridSize(65)).toBeGreaterThanOrEqual(1 + 65 + 12);
  });
});
