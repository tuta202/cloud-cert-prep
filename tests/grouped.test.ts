import { describe, expect, it } from "vitest";
import { describeAnswers, groupAnswer, isGrouped, parseGroupRow, parseGroups, toggleRowPick, valueOfRow } from "../src/lib/grouped";

describe("grouped questions", () => {
  it("parses a row into its prompt and choices", () => {
    expect(parseGroupRow("group3:A system prompt guides the model. | Yes, No")).toEqual({
      id: "3", prompt: "A system prompt guides the model.", choices: ["Yes", "No"],
    });
  });

  it("keeps multi-word choices intact", () => {
    expect(parseGroupRow("group1:blank1 | content understanding, generative AI, text analysis")?.choices).toEqual([
      "content understanding", "generative AI", "text analysis",
    ]);
  });

  it("is grouped only when every option is a row", () => {
    expect(isGrouped(["group1:a | x, y", "group2:b | x, y"])).toBe(true);
    expect(isGrouped(["Plain option", "Another"])).toBe(false);
    expect(isGrouped(["group1:a | x, y", "Plain"])).toBe(false);
    expect(isGrouped([])).toBe(false);
    expect(parseGroups(["Plain"])).toBeNull();
  });

  it("picks one choice per row and takes it back", () => {
    expect(toggleRowPick(["group2:No"], "1", "Yes")).toEqual(["group2:No", "group1:Yes"]);
    expect(toggleRowPick(["group1:Yes"], "1", "No")).toEqual(["group1:No"]);
    expect(toggleRowPick(["group1:Yes", "group2:No"], "1", "Yes")).toEqual(["group2:No"]);
  });

  it("reads and formats answers", () => {
    expect(groupAnswer("2", "Yes")).toBe("group2:Yes");
    expect(valueOfRow(["group1:No", "group2:Yes"], "2")).toBe("Yes");
    expect(valueOfRow(["group1:No"], "2")).toBeUndefined();
    expect(describeAnswers(["group10:B", "group2:Yes", "group1:No"])).toBe("1: No · 2: Yes · 10: B");
  });
});
