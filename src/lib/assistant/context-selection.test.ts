import { describe, expect, it } from "vitest";
import { normalizeRelevantMessageIndexes } from "./context-selection";

describe("assistant relevant message selection", () => {
  it("keeps unique valid indexes in conversation order", () => {
    expect(normalizeRelevantMessageIndexes([3, 1, 3, 8, -1, 1.5, "2"], 4)).toEqual([
      1,
      3,
    ]);
  });

  it("returns no indexes for malformed selections", () => {
    expect(normalizeRelevantMessageIndexes(null, 3)).toEqual([]);
    expect(normalizeRelevantMessageIndexes([0, 1], -1)).toEqual([]);
  });
});
