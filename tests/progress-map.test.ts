import { describe, expect, it } from "vitest";
import { blockPosition, blockState, columnsFor, countStates, isSoftwareRenderer, nextInState, weakStretches } from "../src/lib/progress-map";

describe("progress map", () => {
  it("reads the state of a question from its progress row", () => {
    expect(blockState(undefined)).toBe("new");
    expect(blockState({ last_correct: true })).toBe("correct");
    expect(blockState({ last_correct: false })).toBe("wrong");
    expect(blockState({ last_correct: null })).toBe("answered");
    expect(countStates(["new", "wrong", "new"])).toEqual({ correct: 0, wrong: 1, answered: 0, new: 2 });
  });

  it("lays a big exam out in rows of 40, a small one narrower", () => {
    expect(columnsFor(1019)).toBe(40);
    expect(columnsFor(40)).toBe(8);
    expect(columnsFor(1)).toBe(2);
    expect(columnsFor(0)).toBe(1);
    expect(columnsFor(1019, 20)).toBe(20);
  });

  it("centres the blocks and reads left to right, first row at the back", () => {
    expect(blockPosition(0, 40)).toEqual({ x: -3.5, z: -2 });
    expect(blockPosition(7, 40)).toEqual({ x: 3.5, z: -2 });
    expect(blockPosition(8, 40)).toEqual({ x: -3.5, z: -1 });
    expect(blockPosition(39, 40)).toEqual({ x: 3.5, z: 2 });
  });

  it("finds the runs with the most wrong answers", () => {
    expect(weakStretches(["wrong", "new", "wrong", "wrong", "new", "new", "wrong"], 2)).toEqual([
      { start: 2, end: 3, wrong: 2 }, { start: 0, end: 1, wrong: 1 }, { start: 6, end: 6, wrong: 1 },
    ]);
    expect(weakStretches(["new", "correct"])).toEqual([]);
  });

  it("goes to the next block in a state, round the end", () => {
    expect(nextInState(["wrong", "new", "wrong"], 0, "wrong")).toBe(2);
    expect(nextInState(["wrong", "new", "wrong"], 2, "wrong")).toBe(0);
    expect(nextInState(["wrong", "new"], 0, "wrong")).toBe(0);
    expect(nextInState(["new"], 0, "wrong")).toBeNull();
  });

  it("tells a software renderer from a graphics card", () => {
    expect(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")).toBe(true);
    expect(isSoftwareRenderer("llvmpipe (LLVM 17.0.6, 256 bits)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (Intel, Mesa Intel(R) HD Graphics 4000 (IVB GT2), OpenGL ES 3.0)")).toBe(false);
  });
});
