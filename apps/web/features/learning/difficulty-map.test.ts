import { describe, expect, it } from "vitest";
import {
  buildDifficultyMap,
  calculateTrend,
  classifyDifficulty,
  difficultyCountByStudent,
  parseSkillResultRow,
  summarizeBySkill,
  type SkillResultRow,
} from "./difficulty-map";

function row(partial: Partial<SkillResultRow>): SkillResultRow {
  return {
    classId: "c1",
    studentId: "s1",
    skillId: "k1",
    examId: "e1",
    assessedOn: "2026-03-01",
    correct: 0,
    total: 0,
    sampleSize: 0,
    ...partial,
  };
}

describe("classifyDifficulty", () => {
  it("não rotula com amostra abaixo do mínimo", () => {
    expect(classifyDifficulty(0, 2)).toBe("insufficient");
    expect(classifyDifficulty(null, 10)).toBe("insufficient");
  });

  it("respeita os limites 50% e 75%", () => {
    expect(classifyDifficulty(49.99, 3)).toBe("difficulty");
    expect(classifyDifficulty(50, 3)).toBe("developing");
    expect(classifyDifficulty(74.99, 3)).toBe("developing");
    expect(classifyDifficulty(75, 3)).toBe("mastered");
  });
});

describe("calculateTrend", () => {
  it("exige duas avaliações", () => {
    expect(calculateTrend([row({ correct: 1, total: 2 })])).toBe("unknown");
  });

  it("compara a mais recente com as anteriores", () => {
    const rows = [
      row({ examId: "e1", assessedOn: "2026-03-01", correct: 1, total: 4 }),
      row({ examId: "e2", assessedOn: "2026-04-01", correct: 3, total: 4 }),
    ];
    expect(calculateTrend(rows)).toBe("up");
    expect(calculateTrend([...rows].reverse().map((item, index) => ({ ...item, assessedOn: index ? "2026-05-01" : "2026-01-01" })))).toBe("down");
  });

  it("considera estável dentro da tolerância", () => {
    expect(
      calculateTrend([
        row({ examId: "e1", assessedOn: "2026-03-01", correct: 5, total: 10 }),
        row({ examId: "e2", assessedOn: "2026-04-01", correct: 5.5, total: 10 }),
      ]),
    ).toBe("stable");
  });
});

describe("buildDifficultyMap", () => {
  it("soma avaliações do mesmo aluno e habilidade", () => {
    const [status] = buildDifficultyMap([
      row({ examId: "e1", correct: 1, total: 2, sampleSize: 2 }),
      row({ examId: "e2", assessedOn: "2026-04-01", correct: 0, total: 2, sampleSize: 2 }),
    ]);
    expect(status.sampleSize).toBe(4);
    expect(status.percentage).toBe(25);
    expect(status.level).toBe("difficulty");
    expect(status.exams).toBe(2);
  });

  it("usa peso fracionado de questões com várias habilidades", () => {
    const [status] = buildDifficultyMap([row({ correct: 1.5, total: 3, sampleSize: 6 })]);
    expect(status.percentage).toBe(50);
    expect(status.level).toBe("developing");
  });

  it("mantém alunos e habilidades separados", () => {
    const statuses = buildDifficultyMap([
      row({ studentId: "s1", skillId: "k1", correct: 3, total: 3, sampleSize: 3 }),
      row({ studentId: "s1", skillId: "k2", correct: 0, total: 3, sampleSize: 3 }),
      row({ studentId: "s2", skillId: "k2", correct: 1, total: 3, sampleSize: 3 }),
    ]);
    expect(statuses).toHaveLength(3);
    expect(difficultyCountByStudent(statuses).get("s1")).toBe(1);
    const [critical] = summarizeBySkill(statuses);
    expect(critical.skillId).toBe("k2");
    expect(critical.inDifficulty).toBe(2);
  });

  it("não conta dados insuficientes na média da habilidade", () => {
    const [summary] = summarizeBySkill(
      buildDifficultyMap([
        row({ studentId: "s1", correct: 3, total: 3, sampleSize: 3 }),
        row({ studentId: "s2", correct: 0, total: 1, sampleSize: 1 }),
      ]),
    );
    expect(summary.studentsAssessed).toBe(1);
    expect(summary.averagePercentage).toBe(100);
  });
});

describe("parseSkillResultRow", () => {
  it("converte numéricos vindos como texto", () => {
    expect(
      parseSkillResultRow({
        class_id: "c1",
        student_id: "s1",
        skill_id: "k1",
        exam_id: "e1",
        assessed_on: null,
        correct: "0.5",
        total: "1.0",
        sample_size: "2",
      }),
    ).toMatchObject({ correct: 0.5, total: 1, sampleSize: 2 });
  });
});
