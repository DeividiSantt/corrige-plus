import Link from "next/link";
import type { Route } from "next";
import { TargetIcon } from "@phosphor-icons/react/dist/ssr";
import { workspaceData } from "@/features/workspace/data";
import { buildDifficultyMap, summarizeBySkill } from "@/features/learning/difficulty-map";
import { loadSkillResults, loadSkills } from "@/features/learning/skill-dashboard-data";
import { formatPercent, LevelLegend } from "@/features/learning/skill-ui";

export default async function SkillsOverviewPage() {
  const { supabase, organizationId, profile, memberships } = await workspaceData();
  const isAdmin = profile.role === "organization_admin" || profile.role === "platform_admin";
  const activeOrganization = memberships.find((membership) => membership.organization_id === organizationId);
  const organization = Array.isArray(activeOrganization?.organizations) ? activeOrganization.organizations[0] : activeOrganization?.organizations;
  const isSchool = organization?.kind === "school";

  const [classesResult, results] = await Promise.all([
    supabase
      .from("classes")
      .select("id,name,grade,subject")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .is("deleted_at", null)
      .order("name"),
    loadSkillResults(supabase, organizationId),
  ]);
  const classes = classesResult.data ?? [];
  const statuses = buildDifficultyMap(results.rows);
  const skills = await loadSkills(supabase, organizationId, statuses.map((status) => status.skillId));

  const studentClass = new Map(results.rows.map((row) => [row.studentId, row.classId]));
  const perClass = classes.map((item) => {
    const classStatuses = statuses.filter((status) => studentClass.get(status.studentId) === item.id);
    const assessed = classStatuses.filter((status) => status.level !== "insufficient");
    const totalCorrect = assessed.reduce((sum, status) => sum + status.correct, 0);
    const total = assessed.reduce((sum, status) => sum + status.total, 0);
    const studentsInDifficulty = new Set(classStatuses.filter((status) => status.level === "difficulty").map((status) => status.studentId));
    return {
      ...item,
      students: new Set(classStatuses.map((status) => status.studentId)).size,
      average: total > 0 ? (totalCorrect / total) * 100 : null,
      studentsInDifficulty: studentsInDifficulty.size,
      critical: summarizeBySkill(classStatuses).filter((summary) => summary.inDifficulty > 0).slice(0, 3),
    };
  });

  return (
    <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
      <Link href="/dashboard" className="text-sm font-semibold text-primary">← Painel</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">Habilidades e dificuldades</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Veja, em cada turma que você acompanha, quais habilidades os alunos dominam e onde estão as dificuldades. Só entram provas confirmadas com habilidades vinculadas às questões.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSchool && <Link href={"/dashboard/habilidades/escola" as Route} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">Visão da escola</Link>}
          {isAdmin && <Link href={"/dashboard/habilidades/catalogo" as Route} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">Catálogo de habilidades</Link>}
        </div>
      </div>

      {results.error && (
        <section role="alert" className="mt-6 rounded-xl border border-warning bg-warning-soft p-5">
          <h2 className="font-bold">Não foi possível carregar os resultados</h2>
          <p className="mt-1 text-sm">{results.error.includes("student_skill_results") ? "Aplique a migration class_teachers_school_learning no banco conectado ao site." : "Confira sua conexão e tente novamente."}</p>
        </section>
      )}

      <div className="mt-6"><LevelLegend /></div>

      {!classes.length ? (
        <section className="mt-6 rounded-xl border border-border bg-background p-6">
          <h2 className="text-lg font-bold">Nenhuma turma para mostrar</h2>
          <p className="mt-1 text-sm text-muted-foreground">Crie uma turma ou peça à coordenação para vincular você a uma turma.</p>
        </section>
      ) : (
        <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Turmas">
          {perClass.map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/habilidades/turma/${item.id}` as Route}
              className="group rounded-xl border border-border bg-background p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-bold group-hover:text-primary">{item.name}</h2>
                  <p className="text-sm text-muted-foreground">{item.grade}{item.subject ? ` · ${item.subject}` : ""}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary"><TargetIcon size={20} aria-hidden="true" /></span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-surface p-2"><dt className="text-xs text-muted-foreground">Média</dt><dd className="text-lg font-bold tabular-nums">{formatPercent(item.average)}</dd></div>
                <div className="rounded-lg bg-surface p-2"><dt className="text-xs text-muted-foreground">Alunos</dt><dd className="text-lg font-bold tabular-nums">{item.students}</dd></div>
                <div className="rounded-lg bg-danger-soft p-2"><dt className="text-xs text-muted-foreground">Em dificuldade</dt><dd className="text-lg font-bold tabular-nums text-danger">{item.studentsInDifficulty}</dd></div>
              </dl>
              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Habilidades mais críticas</p>
                {item.critical.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {item.critical.map((summary) => (
                      <li key={summary.skillId} className="flex justify-between gap-3">
                        <span className="truncate">{skills.get(summary.skillId)?.name ?? "Habilidade"}</span>
                        <span className="shrink-0 font-semibold text-danger">{summary.inDifficulty} aluno(s)</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">{item.students ? "Nenhuma habilidade em dificuldade." : "Ainda sem resultados com habilidades."}</p>
                )}
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
