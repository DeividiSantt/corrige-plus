import Link from "next/link";
import { DEFAULT_SUBJECTS } from "@/features/workspace/subjects";
import { SubjectRegistrationForm } from "@/features/workspace/subject-registration-form";
import { workspaceData } from "@/features/workspace/data";

export default async function SubjectsPage() {
  const { supabase, organizationId } = await workspaceData();
  const { data: customSubjects, error } = await supabase
    .from("organization_subjects")
    .select("id,name")
    .eq("organization_id", organizationId)
    .order("name");

  return (
    <main className="mx-auto max-w-5xl p-6 sm:p-10">
      <Link href="/dashboard" className="text-sm font-semibold text-primary">← Painel</Link>
      <h1 className="mt-4 text-3xl font-bold">Matérias</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Escolha matérias da lista padrão ou cadastre outras para reutilizar em turmas, avaliações e filtros de desempenho desta instituição.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="space-y-6 rounded-xl border border-border bg-background p-5 sm:p-6">
          <div>
            <h2 className="font-bold">Lista padrão</h2>
            <p className="mt-1 text-sm text-muted-foreground">Componentes curriculares comuns da Educação Básica.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {DEFAULT_SUBJECTS.map((subject) => <li key={subject} className="rounded-md bg-surface px-3 py-2 text-sm">{subject}</li>)}
            </ul>
          </div>

          <div className="border-t border-border pt-5">
            <h2 className="font-bold">Matérias cadastradas pela instituição</h2>
            {error ? <p role="alert" className="mt-3 text-sm text-danger">Não foi possível carregar as matérias cadastradas. Atualize a migration `organization_subjects` no banco e tente novamente.</p> : customSubjects?.length ? (
              <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                {customSubjects.map((subject) => <li key={subject.id} className="px-4 py-3 text-sm">{subject.name}</li>)}
              </ul>
            ) : <p className="mt-3 text-sm text-muted-foreground">Nenhuma matéria personalizada cadastrada.</p>}
          </div>
        </section>

        <section className="h-fit rounded-xl border border-border bg-background p-5">
          <h2 className="font-bold">Adicionar matéria</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">A matéria ficará disponível para todos os professores autorizados desta instituição.</p>
          <SubjectRegistrationForm />
        </section>
      </div>
    </main>
  );
}
