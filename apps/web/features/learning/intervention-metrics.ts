export type InterventionOutcome = "correct" | "incorrect" | "blank" | "multiple" | "cancelled";

export type InterventionMetricSource = {
  id: string;
  title: string;
  subject: string;
  examDate: string | null;
};

export type InterventionMetricsInput = {
  sheets: { id: string; studentId: string; examId: string; examVersionId: string }[];
  exams: InterventionMetricSource[];
  questions: { id: string; examVersionId: string; questionNumber: number; isCancelled: boolean }[];
  results: { sheetId: string; questionNumber: number; result: InterventionOutcome }[];
  skills: { questionId: string; skillId: string; name: string; bnccCode: string | null }[];
};

export type InterventionMetric = {
  kind: "assessment" | "skill";
  source_ref: string;
  assessment: string;
  subject: string;
  date: string | null;
  skill_ref: string | null;
  skill: string | null;
  bncc_code: string | null;
  correct_rate: number;
  correct_weight: number;
  valid_weight: number;
  student_count: number;
  question_count: number;
};

export function buildInterventionMetrics(input: InterventionMetricsInput, minimumStudents = 5): InterventionMetric[] {
  const sheetsById = new Map(input.sheets.map((sheet) => [sheet.id, sheet]));
  const examById = new Map(input.exams.map((exam) => [exam.id, exam]));
  const questionByVersionNumber = new Map(input.questions.map((question) => [`${question.examVersionId}:${question.questionNumber}`, question]));
  const skillsByQuestion = new Map<string, Map<string, InterventionMetricsInput["skills"][number]>>();
  for (const skill of input.skills) {
    const linked = skillsByQuestion.get(skill.questionId) ?? new Map();
    linked.set(skill.skillId, skill);
    skillsByQuestion.set(skill.questionId, linked);
  }

  const examRefById = new Map(input.exams.map((exam, index) => [exam.id, `assessment_${index + 1}`]));
  const examAggregate = new Map<string, { correct: number; total: number; students: Set<string>; questions: Set<number> }>();
  const skillAggregate = new Map<string, { correct: number; total: number; students: Set<string>; questions: Set<number>; skill: InterventionMetricsInput["skills"][number] }>();

  for (const result of input.results) {
    if (result.result === "cancelled") continue;
    const sheet = sheetsById.get(result.sheetId);
    if (!sheet) continue;
    const question = questionByVersionNumber.get(`${sheet.examVersionId}:${result.questionNumber}`);
    if (!question || question.isCancelled) continue;

    const exam = examById.get(sheet.examId);
    if (!exam) continue;
    const aggregate = examAggregate.get(exam.id) ?? { correct: 0, total: 0, students: new Set<string>(), questions: new Set<number>() };
    aggregate.total += 1;
    if (result.result === "correct") aggregate.correct += 1;
    aggregate.students.add(sheet.studentId);
    aggregate.questions.add(result.questionNumber);
    examAggregate.set(exam.id, aggregate);

    const linkedSkills = [...(skillsByQuestion.get(question.id)?.values() ?? [])];
    if (!linkedSkills.length) continue;
    const weight = 1 / linkedSkills.length;
    for (const skill of linkedSkills) {
      const key = `${exam.id}:${skill.skillId}`;
      const skillScore = skillAggregate.get(key) ?? { correct: 0, total: 0, students: new Set<string>(), questions: new Set<number>(), skill };
      skillScore.total += weight;
      if (result.result === "correct") skillScore.correct += weight;
      skillScore.students.add(sheet.studentId);
      skillScore.questions.add(result.questionNumber);
      skillAggregate.set(key, skillScore);
    }
  }

  const metrics: InterventionMetric[] = [];
  for (const [examId, aggregate] of examAggregate) {
    if (aggregate.students.size < minimumStudents) continue;
    const exam = examById.get(examId)!;
    metrics.push({
      kind: "assessment",
      source_ref: examRefById.get(examId)!,
      assessment: examRefById.get(examId)!,
      subject: exam.subject,
      date: exam.examDate,
      skill_ref: null,
      skill: null,
      bncc_code: null,
      correct_rate: roundPercent(aggregate.correct / aggregate.total),
      correct_weight: aggregate.correct,
      valid_weight: aggregate.total,
      student_count: aggregate.students.size,
      question_count: aggregate.questions.size,
    });
  }
  for (const [key, aggregate] of skillAggregate) {
    if (aggregate.students.size < minimumStudents) continue;
    const examId = key.slice(0, key.lastIndexOf(":"));
    const exam = examById.get(examId)!;
    const sourceRef = examRefById.get(examId)!;
    metrics.push({
      kind: "skill",
      source_ref: sourceRef,
      assessment: sourceRef,
      subject: exam.subject,
      date: exam.examDate,
      skill_ref: aggregate.skill.skillId,
      skill: aggregate.skill.name,
      bncc_code: aggregate.skill.bnccCode,
      correct_rate: roundPercent(aggregate.correct / aggregate.total),
      correct_weight: roundWeight(aggregate.correct),
      valid_weight: roundWeight(aggregate.total),
      student_count: aggregate.students.size,
      question_count: aggregate.questions.size,
    });
  }
  return metrics.sort((left, right) => (left.date ?? "").localeCompare(right.date ?? "") || left.assessment.localeCompare(right.assessment) || (left.skill ?? "").localeCompare(right.skill ?? ""));
}

function roundPercent(value: number) {
  return Math.round(value * 1000) / 10;
}

function roundWeight(value: number) {
  return Math.round(value * 100) / 100;
}
