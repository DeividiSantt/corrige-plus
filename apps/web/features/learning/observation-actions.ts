"use server";

import { revalidatePath } from "next/cache";
import { workspaceData } from "@/features/workspace/data";
import { learningObservationSchema } from "./observation-schema";

export type ObservationActionState = { status: "idle" | "success" | "error"; message?: string };

export async function createLearningObservationAction(
  _previousState: ObservationActionState,
  formData: FormData,
): Promise<ObservationActionState> {
  const parsed = learningObservationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Confira os dados do registro." };
  }

  let workspace;
  try {
    workspace = await workspaceData();
  } catch {
    return { status: "error", message: "Sua sessão expirou. Entre novamente para salvar." };
  }

  const { supabase, userId, organizationId } = workspace;
  const input = parsed.data;
  const { data: student } = await supabase
    .from("students")
    .select("id,class_id")
    .eq("id", input.studentId)
    .eq("class_id", input.classId)
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .is("deleted_at", null)
    .maybeSingle();
  if (!student) return { status: "error", message: "Aluno não encontrado nesta turma ou sem autorização." };

  const { error } = await supabase.from("learning_observations").insert({
    organization_id: organizationId,
    class_id: input.classId,
    student_id: input.studentId,
    recorded_by: userId,
    occurred_on: input.occurredOn,
    activity_title: input.activityTitle,
    skill_name: input.skillName,
    completed: input.completed,
    not_completed: input.notCompleted,
    demonstrated: input.demonstrated,
    support_needed: input.supportNeeded,
  });
  if (error) return { status: "error", message: "Não foi possível salvar o registro. Verifique se a migration de acompanhamento foi aplicada." };

  revalidatePath("/dashboard/acompanhamento");
  revalidatePath("/dashboard/desempenho");
  return { status: "success", message: "Observação pedagógica registrada. Ela não altera notas nem indicadores de prova." };
}
