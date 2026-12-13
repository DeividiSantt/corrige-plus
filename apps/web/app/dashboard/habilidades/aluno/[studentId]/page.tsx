import Link from "next/link";
import type { Route } from "next";
import { workspaceData } from "@/features/workspace/data";
import { buildDifficultyMap, type SkillResultRow, type StudentSkillStatus } from "@/features/learning/difficulty-map";
import { isUuid, loadExams, loadSkillResults, loadSkills, type SkillInfo } from "@/features/learning/skill-dashboard-data";
import { LearningProgressChart, type LearningProgressPoint } from "@/features/learning/progress-chart";
import { formatPercent, LevelBadge, TrendLabel } from "@/features/learning/skill-ui";

function percentOf(rows: SkillResultRow[]) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  return total > 0 ? (rows.reduce((sum, row) => sum + row.correct, 0) / total) * 100 : null;
}

function SkillList({ title, items, skills, empty }: { title: string; items: StudentSkillStatus[]; skills: Map<string, SkillInfo>; empty: string }) {
  return (
    <section className="rounded-xl border border-border bg-background" aria-label={title}>
      <h2 className="border-b border-border p-5 font-bold">{title}</h2>
      {items.length ? (
        <ul className="divide-y divide-border">
          {items.map((status) => (
            <li key={status.skillId} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 text-sm font-semibold">{skills.get(status.skillId)?.name ?? "Habilidade"}</span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="text-sm font-bold tabular-nums">{formatPercent(status.percentage)}</span>
                <span className="text-xs text-muted-foreground">{status.sampleSize} questões</span>
                <TrendLabel trend={status.trend} />
                <LevelBadge level={status.level} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-5 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export default async function StudentSkillsPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  if (!isUuid(studentId)) return <main className="p-8">Aluno não encontrado.</main>;
  const { supabase, organizationId } = await workspaceData();

  const { data: student } = await supabase
    .from("students")
    .select("id,full_name,class_id,classes(name)")
    .eq("id", studentId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!student) return <main className="p-8">Aluno não encontrado ou sem acesso.</main>;
  const className = (Array.isArray(student.classes) ? student.classes[0]?.name : (student.classes as { name: string } | null)?.name) ?? "Turma";

  const [studentResults, classResults] = await Promise.all([
    loadSkillResults(supabase, organizationId, { studentId }),
    loadSkillResults(supabase, organizationId, { classId: student.class_id }),
  ]);
  const [skills, exams] = await Promise.all([
    loadSkills(supabase, organizationId, studentResults.rows.map((row) => row.skillId)),
    loadExams(supabase, organizationId, studentResults.rows.map((row) => row.examId)),
  ]);

  const statuses = buildDifficultyMap(studentResults.rows);
  const byPercent = (left: StudentSkillStatus, right: StudentSkillStatus) => (left.percentage ?? 0) - (right.percentage ?? 0);
  const difficulties = statuses.filter((status) => status.level === "difficulty").sort(byPercent);
  const developing = statuses.filter((status) => status.level === "developing").sort(byPercent);
  const mastered = statuses.filter((status) => status.level === "mastered").sort((left, right) => byPercent(right, left));
  const insufficient = statuses.filter((status) => status.level === "insufficient");

  const examIds = [...new Set(studentResults.rows.map((row) => row.examId))].sort((left, right) =>
    (exams.get(left)?.examDate ?? studentResults.rows.find((row) => row.examId === left)?.assessedOn ?? "").localeCompare(
      exams.get(right)?.examDate ?? studentResults.rows.find((row) => row.examId === right)?.assessedOn ?? "",
    ),
  );
  const history = examIds.map((examId) => {
    const own = studentResults.rows.filter((row) => row.examId === examId);
    const classRows = classResults.rows.filter((row) => row.examId === examId);
    return {
      examId,
      title: exams.get(examId)?.title ?? "Avaliação",
      subject: exams.get(examId)?.subject ?? "",
      date: own[0]?.assessedOn ?? null,
      percent: percentOf(own),
      classAverage: percentOf(classRows),
      skills: new Set(own.map((row) => row.skillId)).size,
    };
  });
  const points: LearningProgressPoint[] = history
    .filter((item) => item.percent !== null)
    .map((item) => ({
      id: item.examId,
      label: item.date ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(new Date(`${item.date}T12:00:00`)) : "—",
      title: item.title,
      score: (item.percent ?? 0) / 10,
      classAverage: item.classAverage === null ? null : item.classAverage / 10,
    }));

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <Link href={`/dashboard/habilidades/turma/${student.class_id}` as Route} className="text-sm font-semibold text-primary">← {className}</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{student.full_name}</h1>
          <p className="mt-2 text-muted-foreground">{className} · Perfil de habilidades</p>
        </div>
        <Link href={`/dashboard/acompanhamento?turma=${student.class_id}` as Route} className="inline-flex min-h-11 items-center self-start rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">
          Observações e intervenções
        </Link>
      </div>

      {studentResults.error && <p role="alert" className="mt-6 rounded-lg bg-warning-soft p-4 text-sm">Não foi possível carregar os resultados deste aluno.</p>}

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Resumo">
        {[
          { label: "Dificuldade", value: difficulties.length, tone: "text-danger" },
          { label: "Em desenvolvimento", value: developing.length, tone: "" },
          { label: "Dominadas", value: mastered.length, tone: "text-success" },
          { label: "Dados insuficientes", value: insufficient.length, tone: "text-muted-foreground" },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-border bg-background p-4">
            <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${metric.tone}`}>{metric.value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6">
        <SkillList title="Dificuldades" items={difficulties} skills={skills} empty="Nenhuma habilidade em dificuldade." />
        <SkillList title="Em desenvolvimento" items={developing} skills={skills} empty="Nenhuma habilidade em desenvolvimento." />
        <SkillList title="Pontos fortes" items={mastered} skills={skills} empty="Ainda não há habilidades dominadas." />
        {insufficient.length > 0 && <SkillList title="Dados insuficientes (menos de 3 questões)" items={insufficient} skills={skills} empty="" />}
      </div>

      <section className="mt-8" aria-labelledby="evolution-title">
        <h2 id="evolution-title" className="text-lg font-bold">Evolução nas habilidades</h2>
        <p className="mt-1 text-sm text-muted-foreground">Acerto nas questões com habilidade vinculada, em escala de 0 a 10, comparado com a média da turma.</p>
        <LearningProgressChart points={points} studentName={student.full_name} subject="habilidades" />
      </section>

      <section className="mt-8" aria-labelledby="history-title">
        <h2 id="history-title" className="text-lg font-bold">Histórico de avaliações</h2>
        {history.length ? (
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-background">
            <table className="min-w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr><th scope="col" className="p-3">Avaliação</th><th scope="col" className="p-3">Matéria</th><th scope="col" className="p-3">Data</th><th scope="col" className="p-3 text-right">Aluno</th><th scope="col" className="p-3 text-right">Turma</th><th scope="col" className="p-3 text-right">Habilidades</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...history].reverse().map((item) => (
                  <tr key={item.examId}>
                    <td className="p-3 font-semibold">{item.title}</td>
                    <td className="p-3">{item.subject}</td>
                    <td className="p-3 tabular-nums">{item.date ? new Intl.DateTimeFormat("pt-BR").format(new Date(`${item.date}T12:00:00`)) : "—"}</td>
                    <td className="p-3 text-right font-bold tabular-nums">{formatPercent(item.percent)}</td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">{formatPercent(item.classAverage)}</td>
                    <td className="p-3 text-right tabular-nums">{item.skills}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Nenhuma avaliação confirmada com habilidades vinculadas.</p>
        )}
      </section>
    </main>
  );
}
