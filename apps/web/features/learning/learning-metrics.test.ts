import { describe, expect, it } from "vitest";
import { calculateExamAccuracy, calculateSkillAccuracy } from "./learning-metrics";

describe("learning metrics", () => {
  it("counts blank and multiple answers as incorrect and excludes cancelled questions", () => {
    const result = calculateExamAccuracy([
      { questionNumber: 1, result: "correct", skillIds: [] },
      { questionNumber: 2, result: "blank", skillIds: [] },
      { questionNumber: 3, result: "multiple", skillIds: [] },
      { questionNumber: 4, result: "cancelled", skillIds: [] },
    ]);
    expect(result).toMatchObject({ correct: 1, total: 3, sampleSize: 3 });
    expect(result.percentage).toBeCloseTo(100 / 3);
  });

  it("splits a question's weight equally across linked skills", () => {
    expect(calculateSkillAccuracy([
      { questionNumber: 1, result: "correct", skillIds: ["b", "a", "a"] },
      { questionNumber: 2, result: "incorrect", skillIds: ["a"] },
      { questionNumber: 3, result: "cancelled", skillIds: ["b"] },
      { questionNumber: 4, result: "correct", skillIds: [] },
    ])).toEqual([
      { skillId: "a", correct: 0.5, total: 1.5, sampleSize: 2, percentage: (1 / 3) * 100 },
      { skillId: "b", correct: 0.5, total: 0.5, sampleSize: 1, percentage: 100 },
    ]);
  });

  it("returns a null percentage for an empty sample", () => {
    expect(calculateExamAccuracy([])).toEqual({ correct: 0, total: 0, sampleSize: 0, percentage: null });
  });
});
