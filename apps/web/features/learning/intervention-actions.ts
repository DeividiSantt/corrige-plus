"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { workspaceData } from "@/features/workspace/data";
import { containsKnownStudentIdentifier, containsLikelyPersonalData, interventionPlanSchema } from "./intervention-schema";

export type SaveInterventionState = { status: "idle" | "success" | "error"; message?: string; planId?: string };

const saveSchema = z.object({
  classId: z.string().uuid(),
  planId: z.string().uuid().optional().or(z.literal("")),
  title: z.string().trim().min(2).max(160),
  plan: z.string().min(2).max(30_000),
});

export async function saveClassInterventionPlanAction(
  _previousState: SaveInterventionState,
  formData: FormData,
): Promise<SaveInterventionState> {
  const parsed = saveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "Revise o título e o conteúdo do plano antes de salvar." };

  let workspace;
  try { workspace = await workspaceData(); } catch { return { status: "error", message: "Sua sessão expirou. Entre novamente para salvar." }; }
  const { supabase, userId, organizationId, profile } = workspace;
  let rawPlan: unknown;
  try { rawPlan = JSON.parse(parsed.data.plan); } catch { return { status: "error", message: "O rascunho não está em um formato válido. Gere ou revise o plano novamente." }; }
  const planResult = interventionPlanSchema.safeParse(rawPlan);
  if (!planResult.success) return { status: "error", message: "Confira se todos os campos do plano estão preenchidos." };

  const { data: classRow } = await supabase
    .from("classes")
    .select("id,created_by")
    .eq("id", parsed.data.classId)
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .maybeSingle();
  const isAdmin = profile.role === "organization_admin" || profile.role === "platform_admin";
  if (!classRow || (classRow.created_by !== userId && !isAdmin)) return { status: "error", message: "Turma não encontrada ou sem autorização." };

  const { data: students, error: studentError } = await supabase
    .from("students")
    .select("full_name,registration_number")
    .eq("organization_id", organizationId)
    .eq("class_id", parsed.data.classId)
    .eq("status", "active");
  if (studentError) return { status: "error", message: "Não foi possível validar o plano para esta turma." };
  const identifiers = (students ?? []).flatMap((student) => [student.full_name, student.registration_number]);
  const serializedPlan = `${parsed.data.title}\n${JSON.stringify(planResult.data)}`;
  if (containsKnownStudentIdentifier(serializedPlan, identifiers) || containsLikelyPersonalData(serializedPlan)) {
    return { status: "error", message: "Remova possíveis dados identificáveis dos estudantes antes de salvar." };
  }

  const content = { title: parsed.data.title, plan: planResult.data };
  let savedPlanId = parsed.data.planId;
  if (parsed.data.planId) {
    const { data, error } = await supabase.from("class_intervention_plans")
      .update(content)
      .eq("id", parsed.data.planId)
      .eq("class_id", parsed.data.classId)
      .eq("organization_id", organizationId)
      .select("id")
      .maybeSingle();
    if (error || !data) return { status: "error", message: "Não foi possível atualizar. O rascunho permanece aberto; confira seu acesso e a migration." };
    savedPlanId = data.id;
  } else {
    const { data, error } = await supabase.from("class_intervention_plans")
      .insert({ ...content, class_id: parsed.data.classId, organization_id: organizationId, created_by: userId })
      .select("id")
      .single();
    if (error || !data) return { status: "error", message: "Não foi possível salvar. O rascunho permanece aberto; confira a conexão e a migration." };
    savedPlanId = data.id;
  }

  revalidatePath("/dashboard/acompanhamento");
  return { status: "success", message: "Plano salvo no histórico da turma.", planId: savedPlanId };
}
