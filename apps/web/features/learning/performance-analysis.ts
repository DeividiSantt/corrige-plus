export type QuestionOutcomeCount = {
  questionNumber: number;
  correct: number;
  total: number;
};

export function scoreOnTen(score: number | string | null, totalScore: number | string | null) {
  const value = Number(score);
  const maximum = Number(totalScore);
  if (score === null || totalScore === null || !Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return null;
  return Math.round(Math.max(0, Math.min(10, (value / maximum) * 10)) * 100) / 100;
}

export function assessmentPeriodLabel(title: string, examDate: string | null) {
  const titlePeriod = title.match(/\b([1-4])\s*[º°ªo]?\s*bim(?:estre)?\b|\bbimestre\s*([1-4])\b/i);
  const bimester = titlePeriod?.[1] ?? titlePeriod?.[2];
  if (bimester) return `${bimester}º bim.`;
  if (!examDate) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" })
    .format(new Date(`${examDate}T12:00:00Z`))
    .replace(".", "");
}

export function rankMostMissedQuestions(questions: QuestionOutcomeCount[], limit = 3) {
  return questions
    .filter((question) => question.total > 0 && question.total > question.correct)
    .map((question) => ({
      ...question,
      incorrect: question.total - question.correct,
      incorrectRate: ((question.total - question.correct) / question.total) * 100,
    }))
    .sort((left, right) => right.incorrectRate - left.incorrectRate || right.incorrect - left.incorrect || left.questionNumber - right.questionNumber)
    .slice(0, limit);
}
