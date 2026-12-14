import { describe, expect, it } from "vitest";
import { isFinalizedResult, resultStatusLabel } from "./results-export-helpers";

describe("results export helpers", () => {
  it("treats corrected and manually corrected cards as finalized", () => {
    expect(isFinalizedResult({ status: "corrected", result_status: "corrected" })).toBe(true);
    expect(isFinalizedResult({ status: "corrected", result_status: "manually_changed" })).toBe(true);
  });

  it("keeps pending and review cards out of the corrected-only export", () => {
    expect(isFinalizedResult({ status: "generated", result_status: "awaiting_upload" })).toBe(false);
    expect(isFinalizedResult({ status: "review_required", result_status: "review_required" })).toBe(false);
    expect(isFinalizedResult({ status: "failed", result_status: "resubmission_required" })).toBe(false);
  });

  it("labels a generated card without an upload as not submitted", () => {
    expect(resultStatusLabel({ status: "generated", result_status: "awaiting_upload" })).toBe("Não enviado");
  });
});
