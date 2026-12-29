import { describe, expect, it } from "vitest";
import { allRight, blockState, countStates, isSoftwareRenderer, islandLayout, islandRange, islandsPerRow, islandSummary, nextInState, previewText, weakStretches } from "../src/lib/progress-map";

describe("progress map", () => {
  it("reads the state of a question from its progress row", () => {
    expect(blockState(undefined)).toBe("new");
    expect(blockState({ last_correct: true })).toBe("correct");
    expect(blockState({ last_correct: false })).toBe("wrong");
    expect(blockState({ last_correct: null })).toBe("answered");
    expect(countStates(["new", "wrong", "new"])).toEqual({ correct: 0, wrong: 1, answered: 0, new: 2 });
  });

  it("splits an exam into islands of 100, as many side by side as the window shape asks", () => {
    expect(islandLayout(1019, 4).islands.map((i) => [i.first, i.last])).toContainEqual([1000, 1018]);
    expect(islandLayout(1019, 4).islands).toHaveLength(11);
    expect(islandLayout(1019, 4).blocks).toHaveLength(1019);
    expect(islandsPerRow(1019, 1.8)).toBe(4);
    expect(islandsPerRow(1019, 0.6)).toBe(3);
    expect(islandsPerRow(1019, 2)).toBe(4); // as large as five a row, with no island left alone
    expect(islandsPerRow(40, 1.8)).toBe(1);
    expect(islandLayout(40, 1).islands[0].depth).toBe(4);
  });

  it("puts question 1 front left, numbers going right and then away", () => {
    const { blocks, islands, width, depth } = islandLayout(250, 2);
    expect(blocks[0].x).toBeLessThan(blocks[1].x);
    expect(blocks[0].z).toBe(blocks[9].z);
    expect(blocks[10].z).toBeLessThan(blocks[0].z); // the second row is farther from the eye
    expect(islands[1].x).toBeGreaterThan(islands[0].x);
    expect(islands[2].front).toBeLessThan(islands[0].front);
    expect(Math.max(...blocks.map((p) => p.x))).toBeLessThan(width / 2);
    expect(Math.max(...blocks.map((p) => Math.abs(p.z)))).toBeLessThan(depth / 2);
  });

  it("sums up an island", () => {
    expect(islandSummary(["correct", "wrong", "correct", "new"], 0, 3)).toBe("67% right");
    expect(islandSummary(["answered", "new"], 0, 1)).toBe("answered");
    expect(islandSummary(["new", "correct"], 0, 0)).toBe("not started");
  });

  it("rewards an island only when every question of it is right", () => {
    expect(allRight(["correct", "correct"], 0, 1)).toBe(true);
    expect(allRight(["correct", "new"], 0, 1)).toBe(false);
    expect(allRight(["correct", "answered"], 0, 1)).toBe(false);
    expect(allRight(["wrong", "correct"], 1, 1)).toBe(true);
    expect(allRight([], 0, -1)).toBe(false);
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

  it("knows which island holds a block", () => {
    expect(islandRange(0, 1019)).toEqual({ start: 0, end: 99 });
    expect(islandRange(899, 1019)).toEqual({ start: 800, end: 899 });
    expect(islandRange(1018, 1019)).toEqual({ start: 1000, end: 1018 });
  });

  it("previews a question without changing its words", () => {
    expect(previewText("## Title\n> A **bold** [link](https://x.test) and `code` ![img](a.png)")).toBe("Title A bold link and code");
    expect(previewText("Set `aws_s3_bucket` to s3:* when latency > 5 ms; # of items")).toBe("Set aws_s3_bucket to s3:* when latency > 5 ms; # of items");
    expect(previewText("word ".repeat(10), 12)).toBe("word word wo…");
  });
});
