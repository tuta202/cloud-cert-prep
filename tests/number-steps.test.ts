import { describe, expect, it } from "vitest";
import { stepValue, valueAtOrAfter } from "../src/lib/number-steps";

const values = [1, 2, 4, 7]; // 3, 5 and 6 are held back

describe("numbers with gaps", () => {
  it("steps over a gap both ways and stays at the ends", () => {
    expect(stepValue(values, 2, 1)).toBe(4);
    expect(stepValue(values, 7, -1)).toBe(4);
    expect(stepValue(values, 7, 1)).toBe(7);
    expect(stepValue(values, 1, -1)).toBe(1);
  });

  it("goes to the next number there is, or the last one", () => {
    expect(valueAtOrAfter(values, 3)).toBe(4);
    expect(valueAtOrAfter(values, 4)).toBe(4);
    expect(valueAtOrAfter(values, 0)).toBe(1);
    expect(valueAtOrAfter(values, 99)).toBe(7);
  });
});
