import Link from "next/link";
import type { Route } from "next";
import { workspaceData } from "@/features/workspace/data";
import { SkillImportForm } from "@/features/learning/skill-import-form";

export default async function SkillCatalogPage() {
  const { supabase, organizationId, profile } = await workspaceData();
  const isAdmin = profile.role === "organization_admin" || profile.role === "platform_admin";
  const { data: skills, count } = await supabase
    .from("learning_skills")
    .select("id,name,bncc_code", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("name")
    .limit(300);

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <Link href={"/dashboard/habilidades" as Route} className="text-sm font-semibold text-primary">← Habilidades</Link>
      <h1 className="mt-5 text-3xl font-bold tracking-[-0.02em]">Catálogo de habilidades</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Habilidades disponíveis para vincular às questões das provas. Professores também podem criar novas direto no gabarito.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="rounded-xl border border-border bg-background" aria-labelledby="catalog-title">
          <div className="flex items-center justify-between border-b border-border p-5">
            <h2 id="catalog-title" className="font-bold">Habilidades cadastradas</h2>
            <span className="rounded-full bg-surface px-3 py-1 text-sm font-semibold tabular-nums">{count ?? 0}</span>
          </div>
          {skills?.length ? (
            <ul className="max-h-[36rem] divide-y divide-border overflow-y-auto">
              {skills.map((skill) => (
                <li key={skill.id} className="flex items-start justify-between gap-3 p-4 text-sm">
                  <span>{skill.name}</span>
                  {skill.bncc_code && !skill.name.startsWith(skill.bncc_code) && <span className="shrink-0 text-xs text-muted-foreground">{skill.bncc_code}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">Nenhuma habilidade cadastrada ainda.</p>
          )}
          {(count ?? 0) > (skills?.length ?? 0) && <p className="border-t border-border p-4 text-xs text-muted-foreground">Mostrando as primeiras {skills?.length} de {count}.</p>}
        </section>
        {isAdmin ? <SkillImportForm /> : (
          <section className="rounded-xl border border-border bg-background p-5 text-sm text-muted-foreground">A importação de listas de habilidades é feita pela coordenação.</section>
        )}
      </div>
    </main>
  );
}
