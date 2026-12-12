import Link from "next/link";
import type { Route } from "next";
import { workspaceData } from "@/features/workspace/data";
import { DIFFICULTY_THRESHOLDS } from "@/features/learning/difficulty-map";
import { formatPercent } from "@/features/learning/skill-ui";

type OverviewRow = {
  class_id: string;
  class_name: string;
  grade: string;
  skill_id: string;
  skill_name: string;
  bncc_code: string | null;
  students_assessed: number;
  average_percentage: number | string | null;
  students_in_difficulty: number;
};

function weightedAverage(rows: OverviewRow[]) {
  const weight = rows.reduce((sum, row) => sum + row.students_assessed, 0);
  if (!weight) return null;
  return rows.reduce((sum, row) => sum + Number(row.average_percentage ?? 0) * row.students_assessed, 0) / weight;
}

export default async function SchoolSkillsPage({ searchParams }: { searchParams: Promise<{ serie?: string }> }) {
  const [{ serie }, { supabase, organizationId, memberships }] = await Promise.all([searchParams, workspaceData()]);
  const active = memberships.find((membership) => membership.organization_id === organizationId);
  const organization = Array.isArray(active?.organizations) ? active.organizations[0] : active?.organizations;
  if (organization?.kind !== "school") {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <Link href={"/dashboard/habilidades" as Route} className="text-sm font-semibold text-primary">← Habilidades</Link>
        <p className="mt-6 rounded-xl border border-border bg-background p-6">A visão da escola está disponível apenas em instituições do tipo escola.</p>
      </main>
    );
  }

  const { data, error } = await supabase.rpc("school_learning_overview", {
    p_organization_id: organizationId,
    p_min_sample: DIFFICULTY_THRESHOLDS.minSample,
    p_difficulty_below: DIFFICULTY_THRESHOLDS.difficultyBelow,
    p_min_group: DIFFICULTY_THRESHOLDS.minGroup,
  });
  const allRows = (data ?? []) as OverviewRow[];
  const grades = [...new Set(allRows.map((row) => row.grade))].sort((left, right) => left.localeCompare(right, "pt-BR"));
  const selectedGrade = serie && grades.includes(serie) ? serie : "";
  const rows = selectedGrade ? allRows.filter((row) => row.grade === selectedGrade) : allRows;

  const classMap = new Map<string, OverviewRow[]>();
  for (const row of rows) classMap.set(row.class_id, [...(classMap.get(row.class_id) ?? []), row]);
  const classes = [...classMap.values()]
    .map((list) => ({
      id: list[0].class_id,
      name: list[0].class_name,
      grade: list[0].grade,
      average: weightedAverage(list),
      skills: list.length,
      criticalSkills: list.filter((row) => row.students_assessed > 0 && row.students_in_difficulty / row.students_assessed >= 0.5).length,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));

  const skillMap = new Map<string, OverviewRow[]>();
  for (const row of rows) skillMap.set(row.skill_id, [...(skillMap.get(row.skill_id) ?? []), row]);
  const skills = [...skillMap.values()]
    .map((list) => {
      const assessed = list.reduce((sum, row) => sum + row.students_assessed, 0);
      const inDifficulty = list.reduce((sum, row) => sum + row.students_in_difficulty, 0);
      return {
        id: list[0].skill_id,
        name: list[0].skill_name,
        average: weightedAverage(list),
        classes: list.length,
        share: assessed ? (inDifficulty / assessed) * 100 : 0,
      };
    })
    .sort((left, right) => right.share - left.share || (left.average ?? 0) - (right.average ?? 0));

  return (
    <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
      <Link href={"/dashboard/habilidades" as Route} className="text-sm font-semibold text-primary">← Habilidades</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">Visão da escola</h1>
          <p className="mt-2 max-w-3xl text-muted-foreground">Números agregados de todas as turmas, visíveis para toda a equipe. Nenhum aluno é identificado, e grupos com menos de {DIFFICULTY_THRESHOLDS.minGroup} alunos avaliados não aparecem.</p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-sm font-medium">Série
            <select name="serie" defaultValue={selectedGrade} className="mt-1 block min-h-11 min-w-40 rounded-lg border border-border bg-background px-3">
              <option value="">Todas</option>
              {grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
            </select>
          </label>
          <button type="submit" className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">Aplicar</button>
        </form>
      </div>

      {error && <p role="alert" className="mt-6 rounded-lg bg-warning-soft p-4 text-sm">Não foi possível carregar a visão da escola. Confira se a migration class_teachers_school_learning foi aplicada.</p>}

      {!error && !rows.length ? (
        <section className="mt-6 rounded-xl border border-border bg-background p-6">
          <h2 className="text-lg font-bold">Ainda não há dados suficientes</h2>
          <p className="mt-1 text-sm text-muted-foreground">Os números aparecem quando as turmas tiverem provas confirmadas com habilidades vinculadas.</p>
        </section>
      ) : null}

      {rows.length > 0 && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <section className="rounded-xl border border-border bg-background" aria-labelledby="classes-title">
            <h2 id="classes-title" className="border-b border-border p-5 font-bold">Comparação entre turmas</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th scope="col" className="p-3">Turma</th><th scope="col" className="p-3">Série</th><th scope="col" className="p-3 text-right">Média</th><th scope="col" className="p-3 text-right">Habilidades</th><th scope="col" className="p-3 text-right">Críticas*</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {classes.map((item) => (
                    <tr key={item.id}>
                      <th scope="row" className="p-3 text-left font-semibold">{item.name}</th>
                      <td className="p-3">{item.grade}</td>
                      <td className="p-3 text-right font-bold tabular-nums">{formatPercent(item.average)}</td>
                      <td className="p-3 text-right tabular-nums">{item.skills}</td>
                      <td className="p-3 text-right font-bold tabular-nums text-danger">{item.criticalSkills}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="p-4 text-xs text-muted-foreground">* Habilidades em que metade ou mais dos alunos avaliados está em dificuldade.</p>
          </section>

          <section className="rounded-xl border border-border bg-background" aria-labelledby="skills-title">
            <h2 id="skills-title" className="border-b border-border p-5 font-bold">Habilidades com mais dificuldade na escola</h2>
            <ul className="divide-y divide-border">
              {skills.slice(0, 15).map((skill) => (
                <li key={skill.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold">{skill.name}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-danger">{Math.round(skill.share)}% em dificuldade</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-strong" role="progressbar" aria-label={`${skill.name}: ${Math.round(skill.share)}% dos alunos em dificuldade`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(skill.share)}>
                    <div className="h-full rounded-full bg-danger" style={{ width: `${Math.min(100, skill.share)}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Média {formatPercent(skill.average)} · {skill.classes} turma(s)</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
