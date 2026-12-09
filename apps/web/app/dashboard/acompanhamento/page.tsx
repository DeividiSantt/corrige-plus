import { InterventionWorkspace } from "@/features/learning/intervention-workspace";
import type { InterventionPlan } from "@/features/learning/intervention-schema";
import { workspaceData } from "@/features/workspace/data";

type SavedPlan = {
  id: string;
  class_id: string;
  title: string;
  plan: InterventionPlan;
  created_at: string;
  updated_at: string;
};

export default async function InterventionPage({
  searchParams,
}: {
  searchParams: Promise<{ turma?: string }>;
}) {
  const [{ turma }, { supabase, organizationId }] = await Promise.all([searchParams, workspaceData()]);
  const classesResult = await supabase
    .from("classes")
    .select("id,name,grade,subject")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .order("name");
  const classes = classesResult.data ?? [];
  const selectedClassId = classes.some((item) => item.id === turma) ? turma! : classes[0]?.id ?? "";
  const plansResult = selectedClassId
    ? await supabase
      .from("class_intervention_plans")
      .select("id,class_id,title,plan,created_at,updated_at")
      .eq("organization_id", organizationId)
      .eq("class_id", selectedClassId)
      .order("updated_at", { ascending: false })
      .limit(50)
    : { data: [], error: null };

  return (
    <>
      {classesResult.error ? <main className="mx-auto max-w-6xl px-5 py-8"><p role="alert" className="rounded-lg border border-warning bg-warning-soft p-4 text-sm">Não foi possível carregar as turmas. Atualize a página ou verifique sua conexão.</p></main> : null}
      {plansResult.error && !plansResult.error.message.includes("class_intervention_plans") ? <main className="mx-auto max-w-6xl px-5 py-2"><p role="alert" className="rounded-lg border border-warning bg-warning-soft p-4 text-sm">Não foi possível carregar o histórico de planos.</p></main> : null}
      {plansResult.error?.message.includes("class_intervention_plans") ? <main className="mx-auto max-w-6xl px-5 py-2"><p role="alert" className="rounded-lg border border-warning bg-warning-soft p-4 text-sm">A migration de planos de intervenção ainda não foi aplicada neste banco.</p></main> : null}
      <InterventionWorkspace
        classes={classes}
        selectedClassId={selectedClassId}
        savedPlans={(plansResult.data ?? []) as SavedPlan[]}
      />
    </>
  );
}
