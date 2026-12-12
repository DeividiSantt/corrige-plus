import Link from "next/link";
import type { Route } from "next";
import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import { workspaceData } from "@/features/workspace/data";
import {
  buildDifficultyMap,
  DIFFICULTY_LABELS,
  difficultyCountByStudent,
  summarizeBySkill,
  TREND_LABELS,
} from "@/features/learning/difficulty-map";
import { filterSkillRows, isDate, isUuid, loadExams, loadSkillResults, loadSkills } from "@/features/learning/skill-dashboard-data";
import { formatPercent, LevelCell, LevelLegend } from "@/features/learning/skill-ui";

type Search = { materia?: string; avaliacao?: string; de?: string; ate?: string; ordem?: string };

export default async function ClassSkillMatrixPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<Search>;
}) {
  const [{ classId }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(classId)) return <main className="p-8">Turma não encontrada.</main>;
  const { supabase, organizationId } = await workspaceData();

  const [classResult, studentsResult, results] = await Promise.all([
    supabase.from("classes").select("id,name,grade,subject").eq("id", classId).eq("organization_id", organizationId).maybeSingle(),
    supabase
      .from("students")
      .select("id,full_name")
      .eq("organization_id", organizationId)
      .eq("class_id", classId)
      .eq("status", "active")
      .is("deleted_at", null)
      .order("full_name"),
    loadSkillResults(supabase, organizationId, { classId }),
  ]);
  const classInfo = classResult.data;
  if (!classInfo) return <main className="p-8">Turma não encontrada ou sem acesso.</main>;

  const exams = await loadExams(supabase, organizationId, results.rows.map((row) => row.examId));
  const subjects = [...new Set([...exams.values()].map((exam) => exam.subject))].sort((left, right) => left.localeCompare(right, "pt-BR"));
  const filter = {
    examId: isUuid(query.avaliacao) && exams.has(query.avaliacao) ? query.avaliacao : undefined,
    subject: query.materia && subjects.includes(query.materia) ? query.materia : undefined,
    from: isDate(query.de) ? query.de : undefined,
    to: isDate(query.ate) ? query.ate : undefined,
  };
  const rows = filterSkillRows(results.rows, exams, filter);
  const statuses = buildDifficultyMap(rows);
  const skills = await loadSkills(supabase, organizationId, statuses.map((status) => status.skillId));
  const skillSummaries = summarizeBySkill(statuses);
  const skillColumns = skillSummaries.map((summary) => summary.skillId);
  const statusByKey = new Map(statuses.map((status) => [`${status.studentId}:${status.skillId}`, status]));
  const difficultyCounts = difficultyCountByStudent(statuses);

  const sortByDifficulty = query.ordem === "dificuldades";
  const students = [...(studentsResult.data ?? [])].sort((left, right) =>
    sortByDifficulty
      ? (difficultyCounts.get(right.id) ?? 0) - (difficultyCounts.get(left.id) ?? 0) || left.full_name.localeCompare(right.full_name, "pt-BR")
      : left.full_name.localeCompare(right.full_name, "pt-BR"),
  );

  const exportParams = new URLSearchParams({ turma: classId });
  if (filter.examId) exportParams.set("avaliacao", filter.examId);
  if (filter.subject) exportParams.set("materia", filter.subject);
  if (filter.from) exportParams.set("de", filter.from);
  if (filter.to) exportParams.set("ate", filter.to);

  return (
    <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
      <Link href={"/dashboard/habilidades" as Route} className="text-sm font-semibold text-primary">← Habilidades</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{classInfo.name}</h1>
          <p className="mt-2 text-muted-foreground">{classInfo.grade}{classInfo.subject ? ` · ${classInfo.subject}` : ""} · Mapa de habilidades por aluno</p>
        </div>
        <a
          href={`/api/learning/skill-matrix?${exportParams.toString()}`}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface lg:self-auto"
        >
          <DownloadSimpleIcon size={18} aria-hidden="true" />
          Exportar planilha
        </a>
      </div>

      <form className="mt-6 flex flex-wrap items-end gap-2 rounded-xl border border-border bg-background p-4" aria-label="Filtros">
        <label className="text-sm font-medium">Matéria
          <select name="materia" defaultValue={filter.subject ?? ""} className="mt-1 block min-h-11 min-w-40 rounded-lg border border-border bg-background px-3">
            <option value="">Todas</option>
            {subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Avaliação
          <select name="avaliacao" defaultValue={filter.examId ?? ""} className="mt-1 block min-h-11 min-w-48 max-w-72 rounded-lg border border-border bg-background px-3">
            <option value="">Todas</option>
            {[...exams.values()].map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">De
          <input type="date" name="de" defaultValue={filter.from ?? ""} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="text-sm font-medium">Até
          <input type="date" name="ate" defaultValue={filter.to ?? ""} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="text-sm font-medium">Ordenar
          <select name="ordem" defaultValue={sortByDifficulty ? "dificuldades" : "nome"} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3">
            <option value="nome">Por nome</option>
            <option value="dificuldades">Mais dificuldades primeiro</option>
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Aplicar</button>
      </form>

      {results.error && (
        <p role="alert" className="mt-4 rounded-lg bg-warning-soft p-4 text-sm">Não foi possível carregar os resultados. Confira se a migration class_teachers_school_learning foi aplicada.</p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <LevelLegend />
        <p className="text-xs text-muted-foreground">Percentual de acerto · mínimo de 3 questões para classificar</p>
      </div>

      {!skillColumns.length ? (
        <section className="mt-4 rounded-xl border border-border bg-background p-6">
          <h2 className="text-lg font-bold">Ainda não há habilidades avaliadas nesta turma</h2>
          <p className="mt-1 text-sm text-muted-foreground">Vincule habilidades às questões no gabarito e confirme as correções para ver o mapa.</p>
        </section>
      ) : (
        <section className="mt-4 overflow-x-auto rounded-xl border border-border bg-background" aria-labelledby="matrix-title" tabIndex={0}>
          <h2 id="matrix-title" className="sr-only">Matriz de alunos por habilidade</h2>
          <table className="min-w-full border-separate border-spacing-1 p-2 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-48 bg-background p-2 text-left align-bottom">Aluno</th>
                <th scope="col" className="p-2 text-center align-bottom text-xs text-muted-foreground">Dificuldades</th>
                {skillColumns.map((skillId) => {
                  const skill = skills.get(skillId);
                  return (
                    <th key={skillId} scope="col" className="max-w-32 p-1 align-bottom text-left text-xs font-semibold" title={skill?.name}>
                      <span className="line-clamp-3">{skill?.bnccCode ?? skill?.name ?? "Habilidade"}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <th scope="row" className="sticky left-0 z-10 bg-background p-2 text-left font-semibold">
                    <Link href={`/dashboard/habilidades/aluno/${student.id}` as Route} className="hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">{student.full_name}</Link>
                  </th>
                  <td className="p-2 text-center font-bold tabular-nums text-danger">{difficultyCounts.get(student.id) ?? 0}</td>
                  {skillColumns.map((skillId) => {
                    const status = statusByKey.get(`${student.id}:${skillId}`);
                    const skillName = skills.get(skillId)?.name ?? "Habilidade";
                    if (!status) return <td key={skillId} className="p-0"><span className="flex h-10 min-w-14 items-center justify-center rounded-md text-xs text-muted-foreground" title="Não avaliado">·<span className="sr-only">{skillName}: não avaliado</span></span></td>;
                    return (
                      <td key={skillId} className="p-0">
                        <LevelCell
                          level={status.level}
                          percentage={status.percentage}
                          label={`${skillName}: ${DIFFICULTY_LABELS[status.level]}, ${formatPercent(status.percentage)} em ${status.sampleSize} questões, ${TREND_LABELS[status.trend].toLowerCase()}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="sticky left-0 z-10 bg-background p-2 text-left text-xs text-muted-foreground">Média da turma</th>
                <td />
                {skillSummaries.map((summary) => (
                  <td key={summary.skillId} className="p-2 text-center text-xs font-bold tabular-nums">{formatPercent(summary.averagePercentage)}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {skillColumns.length > 0 && (
        <section className="mt-8" aria-labelledby="skills-list-title">
          <h2 id="skills-list-title" className="text-lg font-bold">Habilidades da turma</h2>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-background">
            {skillSummaries.map((summary) => {
              const skill = skills.get(summary.skillId);
              return (
                <li key={summary.skillId} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0"><strong>{skill?.name ?? "Habilidade"}</strong>{skill?.bnccCode && !skill.name.startsWith(skill.bnccCode) ? <span className="ml-2 text-xs text-muted-foreground">{skill.bnccCode}</span> : null}</span>
                  <span className="flex shrink-0 gap-4 text-sm">
                    <span>Média <strong className="tabular-nums">{formatPercent(summary.averagePercentage)}</strong></span>
                    <span className="text-danger">{summary.inDifficulty} em dificuldade</span>
                    <span>{summary.developing} em desenvolvimento</span>
                    <span className="text-success">{summary.mastered} dominam</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
