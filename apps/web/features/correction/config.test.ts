import { describe, expect, it } from "vitest";
import { hasMinimumSheetResolution } from "./config";

describe("oriented answer-sheet dimensions", () => {
  it("accepts the configured minimum in portrait orientation", () => {
    expect(hasMinimumSheetResolution(800, 1000)).toBe(true);
  });

  it("accepts the comparison photo after rotation", () => {
    expect(hasMinimumSheetResolution(899, 1599)).toBe(true);
  });

  it("continues rejecting images below the configured floor", () => {
    expect(hasMinimumSheetResolution(799, 1599)).toBe(false);
    expect(hasMinimumSheetResolution(1599, 899)).toBe(false);
  });
});
