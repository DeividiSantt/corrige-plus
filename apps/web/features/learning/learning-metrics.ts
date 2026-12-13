export type LearningOutcome = "correct" | "incorrect" | "blank" | "multiple" | "cancelled";

export type ConfirmedAnswer = {
  questionNumber: number;
  result: LearningOutcome;
  skillIds: string[];
};

export type Accuracy = {
  correct: number;
  total: number;
  sampleSize: number;
  percentage: number | null;
};

export type SkillAccuracy = Accuracy & { skillId: string };

function accuracy(correct: number, total: number, sampleSize: number): Accuracy {
  return {
    correct,
    total,
    sampleSize,
    percentage: total > 0 ? (correct / total) * 100 : null,
  };
}

export function calculateExamAccuracy(answers: ConfirmedAnswer[]): Accuracy {
  const eligible = answers.filter((answer) => answer.result !== "cancelled");
  return accuracy(
    eligible.filter((answer) => answer.result === "correct").length,
    eligible.length,
    eligible.length,
  );
}

export function calculateSkillAccuracy(answers: ConfirmedAnswer[]): SkillAccuracy[] {
  const scores = new Map<string, { correct: number; total: number; sampleSize: number }>();

  for (const answer of answers) {
    if (answer.result === "cancelled") continue;
    const skillIds = [...new Set(answer.skillIds)];
    if (skillIds.length === 0) continue;
    const weight = 1 / skillIds.length;

    for (const skillId of skillIds) {
      const score = scores.get(skillId) ?? { correct: 0, total: 0, sampleSize: 0 };
      score.total += weight;
      score.sampleSize += 1;
      if (answer.result === "correct") score.correct += weight;
      scores.set(skillId, score);
    }
  }

  return [...scores.entries()]
    .map(([skillId, score]) => ({ skillId, ...accuracy(score.correct, score.total, score.sampleSize) }))
    .sort((left, right) => left.skillId.localeCompare(right.skillId));
}
