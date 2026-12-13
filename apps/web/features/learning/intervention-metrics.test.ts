import { describe, expect, it } from "vitest";
import { buildInterventionMetrics } from "./intervention-metrics";

describe("buildInterventionMetrics", () => {
  it("excludes cancelled results, weights linked skills, and suppresses samples below five students", () => {
    const students = ["s1", "s2", "s3", "s4", "s5"];
    const sheets = students.map((studentId) => ({
      id: `sheet-${studentId}`,
      studentId,
      examId: "exam-1",
      examVersionId: "version-1",
    }));
    const results = students.flatMap((studentId, index) => [
      { sheetId: `sheet-${studentId}`, questionNumber: 1, result: index === 0 ? "correct" as const : "blank" as const },
      ...(index < 4 ? [{ sheetId: `sheet-${studentId}`, questionNumber: 2, result: "incorrect" as const }] : []),
      { sheetId: `sheet-${studentId}`, questionNumber: 3, result: "cancelled" as const },
    ]);
    const metrics = buildInterventionMetrics({
      sheets,
      exams: [{ id: "exam-1", title: "Prova de Ciências", subject: "Ciências", examDate: "2026-10-20" }],
      questions: [
        { id: "q1", examVersionId: "version-1", questionNumber: 1, isCancelled: false },
        { id: "q2", examVersionId: "version-1", questionNumber: 2, isCancelled: false },
        { id: "q3", examVersionId: "version-1", questionNumber: 3, isCancelled: true },
      ],
      results,
      skills: [
        { questionId: "q1", skillId: "skill-a", name: "Leitura", bnccCode: "EF01LP01" },
        { questionId: "q1", skillId: "skill-b", name: "Interpretação", bnccCode: null },
        { questionId: "q2", skillId: "skill-a", name: "Leitura", bnccCode: "EF01LP01" },
      ],
    });

    expect(metrics).toHaveLength(3);
    const assessment = metrics.find((metric) => metric.kind === "assessment");
    const reading = metrics.find((metric) => metric.skill === "Leitura");
    const interpretation = metrics.find((metric) => metric.skill === "Interpretação");
    expect(assessment).toMatchObject({ correct_rate: 11.1, valid_weight: 9, student_count: 5, question_count: 2 });
    expect(reading).toMatchObject({ correct_weight: 0.5, valid_weight: 6.5, student_count: 5 });
    expect(interpretation).toMatchObject({ correct_rate: 20, student_count: 5 });
    expect(metrics.every((metric) => !("studentId" in metric))).toBe(true);
  });

  it("does not emit any metric with fewer than five distinct contributing students", () => {
    const metrics = buildInterventionMetrics({
      sheets: ["s1", "s2", "s3", "s4"].map((studentId) => ({ id: studentId, studentId, examId: "exam", examVersionId: "version" })),
      exams: [{ id: "exam", title: "Teste", subject: "História", examDate: null }],
      questions: [{ id: "q", examVersionId: "version", questionNumber: 1, isCancelled: false }],
      results: ["s1", "s2", "s3", "s4"].map((sheetId) => ({ sheetId, questionNumber: 1, result: "correct" as const })),
      skills: [{ questionId: "q", skillId: "skill", name: "História", bnccCode: null }],
    });
    expect(metrics).toEqual([]);
  });
});
