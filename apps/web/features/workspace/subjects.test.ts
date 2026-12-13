import { describe, expect, it } from "vitest";
import { DEFAULT_SUBJECTS, mergeSubjectOptions, normalizeSubjectName, subjectComparisonKey } from "./subjects";

describe("subject options", () => {
  it("includes standard subjects and keeps existing custom labels without duplicates", () => {
    const subjects = mergeSubjectOptions([...DEFAULT_SUBJECTS], ["MATEMATICA", "Robótica", "  Robótica  ", "Multidisciplinar"]);

    expect(subjects).toContain("Matemática");
    expect(subjects).toContain("Robótica");
    expect(subjects.filter((subject) => subject === "Robótica")).toHaveLength(1);
    expect(subjects).not.toContain("MATEMATICA");
    expect(subjects).not.toContain("Multidisciplinar");
  });

  it("normalizes names for case-insensitive duplicate checks", () => {
    expect(normalizeSubjectName("  HISTÓRIA ")).toBe("história");
    expect(subjectComparisonKey("HISTORIA")).toBe(subjectComparisonKey("História"));
  });
});
