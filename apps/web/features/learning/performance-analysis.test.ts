import { describe, expect, it } from "vitest";
import { assessmentPeriodLabel, rankMostMissedQuestions, scoreOnTen } from "./performance-analysis";

describe("performance analysis", () => {
  it("normalizes confirmed assessment scores to the 0-10 scale", () => {
    expect(scoreOnTen(7.5, 15)).toBe(5);
    expect(scoreOnTen(15, 15)).toBe(10);
    expect(scoreOnTen(null, 15)).toBeNull();
    expect(scoreOnTen(5, 0)).toBeNull();
  });

  it("uses an explicitly named bimester, falling back to the assessment date", () => {
    expect(assessmentPeriodLabel("Avaliação do 2º bimestre", "2026-08-10")).toBe("2º bim.");
    expect(assessmentPeriodLabel("Prova de História", "2026-08-10")).toMatch(/ago/);
    expect(assessmentPeriodLabel("Sem data", null)).toBe("Sem data");
  });

  it("ranks missed questions by error rate then count", () => {
    expect(rankMostMissedQuestions([
      { questionNumber: 1, correct: 8, total: 10 },
      { questionNumber: 2, correct: 2, total: 10 },
      { questionNumber: 3, correct: 1, total: 5 },
      { questionNumber: 4, correct: 0, total: 0 },
    ], 2)).toEqual([
      { questionNumber: 2, correct: 2, total: 10, incorrect: 8, incorrectRate: 80 },
      { questionNumber: 3, correct: 1, total: 5, incorrect: 4, incorrectRate: 80 },
    ]);
    expect(rankMostMissedQuestions([{ questionNumber: 1, correct: 5, total: 5 }])).toEqual([]);
  });
});
