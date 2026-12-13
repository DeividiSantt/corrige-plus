import Link from "next/link";
import type { Route } from "next";
import { ChartBarIcon, StudentIcon } from "@phosphor-icons/react/dist/ssr";
import { assessmentPeriodLabel, rankMostMissedQuestions, scoreOnTen } from "@/features/learning/performance-analysis";
import { LearningProgressChart } from "@/features/learning/progress-chart";
import { workspaceData } from "@/features/workspace/data";
import { DEFAULT_SUBJECTS, mergeSubjectOptions } from "@/features/workspace/subjects";

type QueryPage<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

async function fetchAll<T>(
  loadPage: (from: number, to: number) => PromiseLike<QueryPage<T>>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await loadPage(from, from + 999);
    if (error) return { rows, error: error.message };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return { rows, error: null };
  }
}

function percent(value: number | null) {
  return value === null ? "—" : `${Math.round(value)}%`;
}

function accuracyBar(value: number | null) {
  if (value === null) return <span className="text-sm text-muted-foreground">Sem resultados</span>;
  return (
    <div className="flex min-w-28 items-center gap-3">
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-strong"
        role="progressbar"
        aria-label={`Aproveitamento: ${Math.round(value)}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span className="w-10 text-right text-sm font-semibold tabular-nums">{percent(value)}</span>
    </div>
  );
}

export default async function LearningPerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ turma?: string; materia?: string }>;
}) {
  const [{ turma, materia }, { supabase, organizationId }] = await Promise.all([searchParams, workspaceData()]);
  const [classesQuery, subjectCatalogResult, allExamSubjectsResult] = await Promise.all([
    supabase.from("classes").select("id,name,grade,subject").eq("organization_id", organizationId).eq("status", "active").order("name"),
    supabase.from("organization_subjects").select("name").eq("organization_id", organizationId).order("name"),
    supabase.from("exams").select("subject").eq("organization_id", organizationId).is("deleted_at", null),
  ]);
  const classes = classesQuery.data ?? [];
  const selectedClassId = classes.some((item) => item.id === turma) ? turma : "";

  const studentsQuery = supabase
    .from("students")
    .select("id,full_name,class_id")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .is("deleted_at", null)
    .order("full_name");
  const sheetsQuery = supabase
    .from("answer_sheets")
    .select("id,student_id,class_id,exam_id,exam_version_id,score,processed_at")
    .eq("organization_id", organizationId)
    .eq("status", "confirmed")
    .is("deleted_at", null)
    .order("processed_at", { ascending: false });
  const [studentsResult, sheetsResult] = await Promise.all([
    fetchAll((from, to) => (selectedClassId ? studentsQuery.eq("class_id", selectedClassId) : studentsQuery).range(from, to)),
    fetchAll((from, to) => (selectedClassId ? sheetsQuery.eq("class_id", selectedClassId) : sheetsQuery).range(from, to)),
  ]);
  const students = studentsResult.rows;
  const sheets = sheetsResult.rows;
  const examIds = [...new Set(sheets.map((sheet) => sheet.exam_id))];
  const versionIds = [...new Set(sheets.map((sheet) => sheet.exam_version_id))];
  const sheetIds = sheets.map((sheet) => sheet.id);

  const [examsResult, questionResult, answersResult, versionsResult] = await Promise.all([
    examIds.length
      ? supabase.from("exams").select("id,title,subject,total_score,total_questions,exam_date").eq("organization_id", organizationId).in("id", examIds)
      : Promise.resolve({ data: [], error: null }),
    versionIds.length
      ? supabase.from("exam_questions").select("id,exam_version_id,question_number,is_cancelled").in("exam_version_id", versionIds)
      : Promise.resolve({ data: [], error: null }),
    sheetIds.length
      ? fetchAll((from, to) => supabase.from("confirmed_question_results").select("answer_sheet_id,question_number,result").in("answer_sheet_id", sheetIds).range(from, to))
      : Promise.resolve({ rows: [], error: null }),
    versionIds.length
      ? supabase.from("exam_versions").select("id,name,code").in("id", versionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const questions = questionResult.data ?? [];
  const questionIds = questions.map((question) => question.id);
  const skillLinksResult = questionIds.length
    ? await supabase.from("exam_question_skills").select("question_id,learning_skills(name,bncc_code)").eq("organization_id", organizationId).in("question_id", questionIds)
    : { data: [], error: null };

  const exams = examsResult.data ?? [];
  const examById = new Map(exams.map((exam) => [exam.id, exam]));
  const versionById = new Map((versionsResult.data ?? []).map((version) => [version.id, version]));
  const availableSubjects = mergeSubjectOptions(
    [...DEFAULT_SUBJECTS],
    subjectCatalogResult.data?.map((subject) => subject.name) ?? [],
    allExamSubjectsResult.data?.map((exam) => exam.subject) ?? [],
    classes.map((item) => item.subject),
  );
  const subjectsWithResults = mergeSubjectOptions(exams.map((exam) => exam.subject));
  const selectedSubject = materia && availableSubjects.includes(materia) ? materia : subjectsWithResults[0] ?? "";
  const studentById = new Map(students.map((student) => [student.id, student]));
  const classById = new Map(classes.map((item) => [item.id, item]));
  const questionsByVersionAndNumber = new Map<string, (typeof questions)[number]>();
  const skillsByQuestion = new Map<string, { name: string; bnccCode: string | null }[]>();
  for (const question of questions) questionsByVersionAndNumber.set(`${question.exam_version_id}:${question.question_number}`, question);
  for (const link of skillLinksResult.data ?? []) {
    const relations = Array.isArray(link.learning_skills) ? link.learning_skills : link.learning_skills ? [link.learning_skills] : [];
    const current = skillsByQuestion.get(link.question_id) ?? [];
    for (const skill of relations) current.push({ name: skill.name, bnccCode: skill.bncc_code });
    skillsByQuestion.set(link.question_id, current);
  }

  const resultsBySheet = new Map<string, Map<number, string>>();
  for (const answer of answersResult.rows) {
    const results = resultsBySheet.get(answer.answer_sheet_id) ?? new Map<number, string>();
    results.set(answer.question_number, answer.result);
    resultsBySheet.set(answer.answer_sheet_id, results);
  }

  const classExamScoreTotals = new Map<string, { total: number; count: number }>();
  for (const sheet of sheets) {
    const exam = examById.get(sheet.exam_id);
    if (!exam || !studentById.has(sheet.student_id)) continue;
    const score = scoreOnTen(sheet.score, exam.total_score);
    if (score === null) continue;
    const key = `${sheet.class_id}:${sheet.exam_id}`;
    const current = classExamScoreTotals.get(key) ?? { total: 0, count: 0 };
    current.total += score;
    current.count += 1;
    classExamScoreTotals.set(key, current);
  }

  const studentStats = new Map<string, { tests: number; correct: number; total: number; latestAt: string | null; latestExam: string; latestPercent: number | null; skills: Map<string, { correct: number; total: number; samples: number }> }>();
  const examStats = new Map<string, { tests: number; totalPercent: number; results: Map<number, { correct: number; total: number }>; resultsByVersion: Map<string, Map<number, { correct: number; total: number }>> }>();
  for (const sheet of sheets) {
    const student = studentById.get(sheet.student_id);
    const exam = examById.get(sheet.exam_id);
    if (!student || !exam) continue;
    const outcomeByQuestion = resultsBySheet.get(sheet.id) ?? new Map<number, string>();
    let correct = 0;
    let total = 0;
    for (const result of outcomeByQuestion.values()) {
      if (result === "cancelled") continue;
      total += 1;
      if (result === "correct") correct += 1;
    }
    const accuracy = total ? (correct / total) * 100 : Number(exam.total_score) > 0 && sheet.score !== null ? (Number(sheet.score) / Number(exam.total_score)) * 100 : null;
    const stats = studentStats.get(student.id) ?? { tests: 0, correct: 0, total: 0, latestAt: null, latestExam: "", latestPercent: null, skills: new Map() };
    stats.tests += 1;
    stats.correct += correct;
    stats.total += total;
    if (!stats.latestAt || (sheet.processed_at && sheet.processed_at > stats.latestAt)) {
      stats.latestAt = sheet.processed_at;
      stats.latestExam = exam.title;
      stats.latestPercent = accuracy;
    }
    for (const [questionNumber, result] of outcomeByQuestion) {
      if (result === "cancelled") continue;
      const question = questionsByVersionAndNumber.get(`${sheet.exam_version_id}:${questionNumber}`);
      const linkedSkills = question ? skillsByQuestion.get(question.id) ?? [] : [];
      const uniqueSkills = [...new Map(linkedSkills.map((skill) => [skill.name, skill])).values()];
      for (const skill of uniqueSkills) {
        const skillStats = stats.skills.get(skill.name) ?? { correct: 0, total: 0, samples: 0 };
        const weight = 1 / uniqueSkills.length;
        skillStats.total += weight;
        skillStats.samples += 1;
        if (result === "correct") skillStats.correct += weight;
        stats.skills.set(skill.name, skillStats);
      }
    }
    studentStats.set(student.id, stats);

    const currentExam = examStats.get(exam.id) ?? { tests: 0, totalPercent: 0, results: new Map(), resultsByVersion: new Map() };
    if (accuracy !== null) {
      currentExam.tests += 1;
      currentExam.totalPercent += accuracy;
    }
    for (const [questionNumber, result] of outcomeByQuestion) {
      if (result === "cancelled") continue;
      const questionStats = currentExam.results.get(questionNumber) ?? { correct: 0, total: 0 };
      questionStats.total += 1;
      if (result === "correct") questionStats.correct += 1;
      currentExam.results.set(questionNumber, questionStats);

      const versionResults = currentExam.resultsByVersion.get(sheet.exam_version_id) ?? new Map<number, { correct: number; total: number }>();
      const versionQuestionStats = versionResults.get(questionNumber) ?? { correct: 0, total: 0 };
      versionQuestionStats.total += 1;
      if (result === "correct") versionQuestionStats.correct += 1;
      versionResults.set(questionNumber, versionQuestionStats);
      currentExam.resultsByVersion.set(sheet.exam_version_id, versionResults);
    }
    examStats.set(exam.id, currentExam);
  }

  const selectedClass = classById.get(selectedClassId);
  const completedSheets = sheets.filter((sheet) => studentById.has(sheet.student_id) && examById.has(sheet.exam_id));
  const allOutcomes = answersResult.rows.filter((item) => item.result !== "cancelled");
  const overallCorrect = allOutcomes.filter((item) => item.result === "correct").length;
  const overallAccuracy = allOutcomes.length ? (overallCorrect / allOutcomes.length) * 100 : null;
  const recentExamRows = [...examStats.entries()]
    .map(([id, stats]) => ({
      exam: examById.get(id)!,
      ...stats,
      mostMissedByVersion: [...stats.resultsByVersion.entries()].map(([versionId, versionResults]) => ({
        versionId,
        questions: rankMostMissedQuestions([...versionResults.entries()].map(([questionNumber, result]) => ({ questionNumber, ...result }))),
      })).filter((version) => version.questions.length),
    }))
    .sort((left, right) => String(right.exam.exam_date ?? "").localeCompare(String(left.exam.exam_date ?? "")))
    .slice(0, 8);
  const dataError = studentsResult.error || sheetsResult.error || answersResult.error || skillLinksResult.error?.message;
  const hasLearningResultsTable = !answersResult.error;

  return (
    <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
      <Link href="/dashboard" className="text-sm font-semibold text-primary">← Painel</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">Desempenho da aprendizagem</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Acompanhe resultados confirmados por turma, avaliação, aluno e habilidade.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <form action="/dashboard/desempenho" className="flex flex-wrap items-end gap-2">
            <label className="text-sm font-medium">Turma
              <select name="turma" defaultValue={selectedClassId} className="mt-1 block min-h-11 min-w-52 rounded-lg border border-border bg-background px-3">
                <option value="">Todas as turmas</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.grade}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Matéria da evolução
              <select name="materia" defaultValue={selectedSubject} className="mt-1 block min-h-11 min-w-48 rounded-lg border border-border bg-background px-3">
                <option value="">Selecione uma matéria</option>
                {availableSubjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
              </select>
            </label>
            <button type="submit" className="min-h-11 rounded-lg border border-border bg-background px-4 text-sm font-semibold hover:bg-surface">Aplicar</button>
          </form>
          <Link href={"/dashboard/materias" as Route} className="min-h-11 inline-flex items-center px-2 text-sm font-semibold text-primary">Cadastrar matérias</Link>
          <Link href={(selectedClassId ? `/dashboard/acompanhamento?turma=${selectedClassId}` : "/dashboard/acompanhamento") as Route} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Criar plano de intervenção</Link>
        </div>
      </div>

      {dataError ? (
        <section role="alert" className="mt-6 rounded-xl border border-warning bg-warning-soft p-5">
          <h2 className="font-bold">Não foi possível carregar todos os dados</h2>
          <p className="mt-1 text-sm">{dataError.includes("confirmed_question_results") || dataError.includes("exam_question_skills") ? "A estrutura de aprendizagem ainda não está disponível neste banco. Aplique a migration learning_foundation no ambiente conectado ao site e tente novamente." : "Confira sua conexão e tente novamente."}</p>
        </section>
      ) : null}

      <section className="mt-7 overflow-hidden rounded-xl border border-border bg-background" aria-label="Resumo do desempenho">
        <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4">
          {[
            { label: "Alunos na turma", value: students.length, detail: selectedClass ? selectedClass.name : "Turmas que você pode acessar" },
            { label: "Provas confirmadas", value: completedSheets.length, detail: "Resultados incluídos no histórico" },
            { label: "Aproveitamento geral", value: percent(overallAccuracy), detail: `${allOutcomes.length} respostas válidas analisadas` },
            { label: "Habilidades acompanhadas", value: new Set([...studentStats.values()].flatMap((stats) => [...stats.skills.keys()])).size, detail: "Com questões vinculadas" },
          ].map((metric, index) => (
            <div key={metric.label} className={`p-5 sm:p-6 ${index > 0 ? "sm:border-l sm:border-border" : ""}`}>
              <p className="text-sm font-semibold text-muted-foreground">{metric.label}</p>
              <p className="mt-3 text-3xl font-bold tabular-nums">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {!dataError && !completedSheets.length ? (
        <section className="mt-6 rounded-xl border border-border bg-background p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary"><ChartBarIcon size={22} aria-hidden="true" /></span>
            <div>
              <h2 className="text-lg font-bold">Seus resultados aparecerão aqui</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Depois de corrigir e confirmar uma avaliação, o CORRIGE+ mostrará o desempenho da turma, de cada aluno e das habilidades trabalhadas. Só entram provas confirmadas.</p>
              <Link href="/dashboard/avaliacoes" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Ver avaliações</Link>
            </div>
          </div>
        </section>
      ) : null}

      {completedSheets.length > 0 ? (
        <>
          <section className="mt-8" aria-labelledby="exams-title">
            <div className="flex items-end justify-between gap-4">
              <div><h2 id="exams-title" className="text-lg font-bold">Desempenho por avaliação</h2><p className="mt-1 text-sm text-muted-foreground">Média de acertos das provas confirmadas.</p></div>
              <Link href="/dashboard/avaliacoes" className="text-sm font-semibold text-primary">Ver avaliações</Link>
            </div>
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-background">
              <div className="hidden grid-cols-[minmax(12rem,1.5fr)_minmax(12rem,1fr)_8rem_7rem] gap-4 border-b border-border bg-surface px-5 py-3 text-xs font-semibold text-muted-foreground sm:grid">
                <span>Avaliação</span><span>Aproveitamento</span><span>Provas</span><span>Questões</span>
              </div>
              {recentExamRows.map(({ exam, tests, totalPercent, results, mostMissedByVersion }) => {
                const questions = [...results.values()];
                const correctRate = questions.reduce((sum, item) => sum + item.correct, 0) / (questions.reduce((sum, item) => sum + item.total, 0) || 1) * 100;
                return <div key={exam.id} className="grid gap-2 border-b border-border p-4 last:border-0 sm:grid-cols-[minmax(12rem,1.5fr)_minmax(12rem,1fr)_8rem_7rem] sm:items-center sm:gap-4 sm:px-5">
                  <div><p className="font-semibold">{exam.title}</p><p className="text-xs text-muted-foreground">{exam.subject}{exam.exam_date ? ` · ${new Intl.DateTimeFormat("pt-BR").format(new Date(`${exam.exam_date}T12:00:00`))}` : ""}</p></div>
                  <div className="sm:hidden">{accuracyBar(questions.length ? correctRate : totalPercent / (tests || 1))}</div>
                  <div className="hidden sm:block">{accuracyBar(questions.length ? correctRate : totalPercent / (tests || 1))}</div>
                  <span className="text-sm text-muted-foreground">{tests} {tests === 1 ? "prova" : "provas"}</span>
                  <span className="text-sm text-muted-foreground">{exam.total_questions}</span>
                  {mostMissedByVersion.length ? <details className="sm:col-span-4">
                    <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold text-primary">Questões com mais erros nesta avaliação</summary>
                    <div className="space-y-3 pb-2">
                      {mostMissedByVersion.map(({ versionId, questions }) => <div key={versionId}>
                        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Versão {versionById.get(versionId)?.code ?? versionById.get(versionId)?.name ?? "sem identificação"}</h3>
                        <ul className="grid gap-2 sm:grid-cols-3">
                          {questions.map((question) => <li key={question.questionNumber} className="rounded-lg border border-border bg-surface p-3">
                            <p className="font-semibold">Questão {question.questionNumber}</p>
                            <p className="mt-1 text-sm text-muted-foreground">{question.incorrect} de {question.total} respostas incorretas · {Math.round(question.incorrectRate)}%</p>
                          </li>)}
                        </ul>
                      </div>)}
                    </div>
                    <p className="pb-2 text-xs text-muted-foreground">Em branco e múltipla marcação contam como erro; anuladas são excluídas. A amostra é desta avaliação, não misturada com outras provas.</p>
                  </details> : null}
                </div>;
              })}
            </div>
          </section>

          <section className="mt-8" aria-labelledby="students-title">
            <div className="flex items-end justify-between gap-4"><div><h2 id="students-title" className="text-lg font-bold">Desempenho por aluno</h2><p className="mt-1 text-sm text-muted-foreground">Abra um aluno para consultar provas e habilidades vinculadas.</p></div><Link href={selectedClassId ? `/dashboard/alunos?turma=${selectedClassId}` : "/dashboard/turmas"} className="text-sm font-semibold text-primary">Gerenciar alunos</Link></div>
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-background">
              {students.map((student) => {
                const stats = studentStats.get(student.id);
                const className = classById.get(student.class_id)?.name ?? "Turma";
                const latest = stats?.latestPercent ?? null;
                const skillRows = [...(stats?.skills.entries() ?? [])].map(([name, value]) => ({ name, ...value })).sort((a, b) => a.name.localeCompare(b.name));
                const studentSheets = sheets.filter((sheet) => sheet.student_id === student.id).slice(0, 6);
                const progressPoints = sheets
                  .filter((sheet) => sheet.student_id === student.id && sheet.class_id === student.class_id)
                  .flatMap((sheet) => {
                    const exam = examById.get(sheet.exam_id);
                    if (!exam || exam.subject !== selectedSubject) return [];
                    const score = scoreOnTen(sheet.score, exam.total_score);
                    if (score === null) return [];
                    const classAverage = classExamScoreTotals.get(`${student.class_id}:${exam.id}`);
                    return [{
                      id: sheet.id,
                      title: exam.title,
                      label: assessmentPeriodLabel(exam.title, exam.exam_date),
                      date: exam.exam_date ?? sheet.processed_at ?? "",
                      score,
                      classAverage: classAverage && classAverage.count ? Math.round((classAverage.total / classAverage.count) * 100) / 100 : null,
                    }];
                  })
                  .sort((left, right) => left.date.localeCompare(right.date));
                return <details key={student.id} className="group border-b border-border last:border-0">
                  <summary className="grid min-h-16 cursor-pointer list-none items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:grid-cols-[minmax(12rem,1.4fr)_minmax(10rem,1fr)_6rem_6rem] sm:px-5">
                    <span className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><StudentIcon size={18} aria-hidden="true" /></span><span className="min-w-0"><span className="block truncate font-semibold">{student.full_name}</span><span className="block truncate text-xs text-muted-foreground">{className}</span></span></span>
                    <span>{accuracyBar(latest)}</span>
                    <span className="text-sm text-muted-foreground">{stats?.tests ?? 0} provas</span>
                    <span className="text-sm font-semibold text-primary group-open:hidden">Detalhes</span><span className="hidden text-sm font-semibold text-primary group-open:block">Fechar</span>
                  </summary>
                  <div className="grid gap-6 border-t border-border bg-surface/60 p-4 sm:grid-cols-2 sm:p-5">
                    <div className="sm:col-span-2"><h3 className="text-sm font-bold">Comparação com avaliações anteriores</h3><p className="mt-1 text-xs text-muted-foreground">Notas confirmadas em {selectedSubject || "matéria selecionada"}, normalizadas para 0–10. A linha tracejada mostra a média da turma na mesma avaliação; o bimestre é identificado apenas quando aparece no título.</p><LearningProgressChart points={progressPoints} studentName={student.full_name} subject={selectedSubject || "matéria"} /></div>
                    <div><h3 className="text-sm font-bold">Provas confirmadas</h3>{studentSheets.length ? <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-background">{studentSheets.map((sheet) => { const exam = examById.get(sheet.exam_id); const answerMap = resultsBySheet.get(sheet.id); const outcomes = [...(answerMap?.values() ?? [])].filter((result) => result !== "cancelled"); const ratio = outcomes.length ? outcomes.filter((result) => result === "correct").length / outcomes.length * 100 : exam && Number(exam.total_score) ? Number(sheet.score ?? 0) / Number(exam.total_score) * 100 : null; return <li key={sheet.id} className="flex items-center justify-between gap-3 px-3 py-2.5"><span className="min-w-0"><span className="block truncate text-sm font-medium">{exam?.title || "Avaliação"}</span><span className="text-xs text-muted-foreground">{sheet.processed_at ? new Intl.DateTimeFormat("pt-BR").format(new Date(sheet.processed_at)) : "Data não informada"}</span></span>{accuracyBar(ratio)}</li>; })}</ul> : <p className="mt-2 text-sm text-muted-foreground">Nenhuma prova confirmada para este aluno.</p>}</div>
                    <div><h3 className="text-sm font-bold">Habilidades acompanhadas</h3>{skillRows.length ? <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-background">{skillRows.map((skill) => <li key={skill.name} className="flex items-center justify-between gap-3 px-3 py-2.5"><span className="min-w-0"><span className="block truncate text-sm font-medium">{skill.name}</span><span className="text-xs text-muted-foreground">{skill.samples} {skill.samples === 1 ? "questão" : "questões"} avaliadas</span></span>{accuracyBar(skill.total ? skill.correct / skill.total * 100 : null)}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Vincule habilidades às questões no gabarito para acompanhar este dado.</p>}</div>
                  </div>
                </details>;
              })}
              {!students.length ? <p className="p-5 text-sm text-muted-foreground">Nenhum aluno ativo encontrado para esta turma.</p> : null}
            </div>
          </section>
        </>
      ) : null}
      {!hasLearningResultsTable && !dataError ? <p className="mt-6 text-xs text-muted-foreground">Aproveitamento por habilidade depende de resultados detalhados das questões confirmadas.</p> : null}
    </main>
  );
}
