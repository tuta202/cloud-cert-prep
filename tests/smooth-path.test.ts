import { describe, expect, it } from "vitest";
import { smoothPath, type Point } from "@/lib/smooth-path";

/** Every y in the path: the curve cannot leave the range of its end and control points. */
const heights = (d: string) => [...d.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1]));

describe("smoothPath", () => {
  // Days without practice sit on the baseline (y = 140); a jump after them used to pull the line under it.
  it("never goes below the baseline or above the highest point", () => {
    const points: Point[] = [[0, 140], [10, 140], [20, 140], [30, 14], [40, 140], [50, 80]];
    const ys = heights(smoothPath(points));
    expect(Math.max(...ys)).toBe(140);
    expect(Math.min(...ys)).toBe(14);
  });

  it("keeps a flat stretch flat", () => {
    expect(new Set(heights(smoothPath([[0, 140], [10, 140], [20, 140]])))).toEqual(new Set([140]));
  });

  it("draws nothing for a single point", () => {
    expect(smoothPath([[0, 0]])).toBe("");
  });
});
