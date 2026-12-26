import { describe, expect, it } from "vitest";
import { togglePick } from "../src/lib/pick";

describe("togglePick", () => {
  it("single answer: picks, switches, and takes back", () => {
    expect(togglePick([], "A", 1)).toEqual(["A"]);
    expect(togglePick(["A"], "B", 1)).toEqual(["B"]);
    expect(togglePick(["A"], "A", 1)).toEqual([]);
  });

  it("several answers: adds up to the limit and takes back", () => {
    expect(togglePick(["A"], "B", 2)).toEqual(["A", "B"]);
    expect(togglePick(["A", "B"], "C", 2)).toEqual(["A", "B"]);
    expect(togglePick(["A", "B"], "A", 2)).toEqual(["B"]);
  });
});
