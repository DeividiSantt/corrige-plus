/**
 * Mapa de dificuldades: classifica cada habilidade de cada aluno a partir dos
 * resultados confirmados (uma linha por aluno × habilidade × avaliação, como
 * devolvida pela RPC `student_skill_results`).
 *
 * Os limites são a única fonte de verdade: a RPC `school_learning_overview`
 * recebe os mesmos valores como parâmetros.
 */
export const DIFFICULTY_THRESHOLDS = {
  /** Abaixo disso não rotulamos o aluno (questões avaliadas). */
  minSample: 3,
  /** Percentual abaixo do qual a habilidade é "Dificuldade". */
  difficultyBelow: 50,
  /** Percentual a partir do qual a habilidade é "Dominada". */
  masteredFrom: 75,
  /** Variação mínima (pontos percentuais) para indicar tendência. */
  trendTolerance: 10,
  /** Grupos menores que isso não aparecem na visão agregada da escola. */
  minGroup: 3,
} as const;

export type DifficultyLevel = "mastered" | "developing" | "difficulty" | "insufficient";
export type Trend = "up" | "down" | "stable" | "unknown";

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  mastered: "Dominada",
  developing: "Em desenvolvimento",
  difficulty: "Dificuldade",
  insufficient: "Dados insuficientes",
};

export const TREND_LABELS: Record<Trend, string> = {
  up: "Melhorando",
  down: "Piorando",
  stable: "Estável",
  unknown: "Sem histórico",
};

export type SkillResultRow = {
  classId: string;
  studentId: string;
  skillId: string;
  examId: string;
  assessedOn: string | null;
  correct: number;
  total: number;
  sampleSize: number;
};

export type StudentSkillStatus = {
  studentId: string;
  skillId: string;
  correct: number;
  total: number;
  sampleSize: number;
  percentage: number | null;
  level: DifficultyLevel;
  trend: Trend;
  exams: number;
};

type Thresholds = Pick<typeof DIFFICULTY_THRESHOLDS, "minSample" | "difficultyBelow" | "masteredFrom" | "trendTolerance">;

export function classifyDifficulty(
  percentage: number | null,
  sampleSize: number,
  thresholds: Thresholds = DIFFICULTY_THRESHOLDS,
): DifficultyLevel {
  if (percentage === null || sampleSize < thresholds.minSample) return "insufficient";
  if (percentage < thresholds.difficultyBelow) return "difficulty";
  if (percentage >= thresholds.masteredFrom) return "mastered";
  return "developing";
}

function percent(correct: number, total: number) {
  return total > 0 ? (correct / total) * 100 : null;
}

/**
 * Compara a avaliação mais recente com a média ponderada das anteriores.
 * Exige ao menos duas avaliações.
 */
export function calculateTrend(
  rows: Pick<SkillResultRow, "assessedOn" | "correct" | "total" | "examId">[],
  tolerance: number = DIFFICULTY_THRESHOLDS.trendTolerance,
): Trend {
  const ordered = [...rows]
    .filter((row) => row.total > 0)
    .sort((left, right) => (left.assessedOn ?? "").localeCompare(right.assessedOn ?? "") || left.examId.localeCompare(right.examId));
  if (ordered.length < 2) return "unknown";
  const latest = ordered[ordered.length - 1];
  const previous = ordered.slice(0, -1);
  const latestPercent = percent(latest.correct, latest.total);
  const previousPercent = percent(
    previous.reduce((sum, row) => sum + row.correct, 0),
    previous.reduce((sum, row) => sum + row.total, 0),
  );
  if (latestPercent === null || previousPercent === null) return "unknown";
  const delta = latestPercent - previousPercent;
  if (delta >= tolerance) return "up";
  if (delta <= -tolerance) return "down";
  return "stable";
}

/** Agrega as linhas por aluno × habilidade e classifica cada combinação. */
export function buildDifficultyMap(rows: SkillResultRow[], thresholds: Thresholds = DIFFICULTY_THRESHOLDS) {
  const groups = new Map<string, SkillResultRow[]>();
  for (const row of rows) {
    const key = `${row.studentId}:${row.skillId}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  const statuses: StudentSkillStatus[] = [];
  for (const group of groups.values()) {
    const correct = group.reduce((sum, row) => sum + row.correct, 0);
    const total = group.reduce((sum, row) => sum + row.total, 0);
    const sampleSize = group.reduce((sum, row) => sum + row.sampleSize, 0);
    const percentage = percent(correct, total);
    statuses.push({
      studentId: group[0].studentId,
      skillId: group[0].skillId,
      correct,
      total,
      sampleSize,
      percentage,
      level: classifyDifficulty(percentage, sampleSize, thresholds),
      trend: calculateTrend(group, thresholds.trendTolerance),
      exams: new Set(group.map((row) => row.examId)).size,
    });
  }
  return statuses;
}

export type SkillSummary = {
  skillId: string;
  studentsAssessed: number;
  averagePercentage: number | null;
  inDifficulty: number;
  developing: number;
  mastered: number;
};

/** Resume, por habilidade, quantos alunos estão em cada situação. */
export function summarizeBySkill(statuses: StudentSkillStatus[]): SkillSummary[] {
  const bySkill = new Map<string, StudentSkillStatus[]>();
  for (const status of statuses) {
    const list = bySkill.get(status.skillId);
    if (list) list.push(status);
    else bySkill.set(status.skillId, [status]);
  }
  return [...bySkill.entries()]
    .map(([skillId, list]) => {
      const assessed = list.filter((status) => status.level !== "insufficient");
      const percentages = assessed.map((status) => status.percentage ?? 0);
      return {
        skillId,
        studentsAssessed: assessed.length,
        averagePercentage: percentages.length ? percentages.reduce((sum, value) => sum + value, 0) / percentages.length : null,
        inDifficulty: list.filter((status) => status.level === "difficulty").length,
        developing: list.filter((status) => status.level === "developing").length,
        mastered: list.filter((status) => status.level === "mastered").length,
      };
    })
    .sort((left, right) => right.inDifficulty - left.inDifficulty || (left.averagePercentage ?? 101) - (right.averagePercentage ?? 101));
}

/** Número de habilidades em dificuldade por aluno (para ordenar a matriz). */
export function difficultyCountByStudent(statuses: StudentSkillStatus[]) {
  const counts = new Map<string, number>();
  for (const status of statuses) {
    if (status.level === "difficulty") counts.set(status.studentId, (counts.get(status.studentId) ?? 0) + 1);
  }
  return counts;
}

/** Converte a linha crua da RPC (numéricos chegam como string). */
export function parseSkillResultRow(row: {
  class_id: string;
  student_id: string;
  skill_id: string;
  exam_id: string;
  assessed_on: string | null;
  correct: number | string;
  total: number | string;
  sample_size: number | string;
}): SkillResultRow {
  return {
    classId: row.class_id,
    studentId: row.student_id,
    skillId: row.skill_id,
    examId: row.exam_id,
    assessedOn: row.assessed_on,
    correct: Number(row.correct),
    total: Number(row.total),
    sampleSize: Number(row.sample_size),
  };
}
