"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { workspaceData } from "@/features/workspace/data";
import { parseSkillsCsv } from "@/features/learning/bncc-csv";

export type SkillImportState = { status: "idle" | "error" | "success"; message?: string; errors?: string[] };

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export async function importSkillsCsvAction(_state: SkillImportState, formData: FormData): Promise<SkillImportState> {
  let workspace;
  try {
    workspace = await workspaceData();
  } catch {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }
  const { supabase, organizationId, userId, profile } = workspace;
  if (profile.role !== "organization_admin" && profile.role !== "platform_admin") {
    return { status: "error", message: "Somente a coordenação pode importar o catálogo de habilidades." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Escolha um arquivo CSV." };
  if (file.size > MAX_FILE_BYTES) return { status: "error", message: "O arquivo deve ter até 2 MB." };

  const { skills, errors } = parseSkillsCsv(await file.text());
  if (!skills.length) {
    return { status: "error", message: "Nenhuma habilidade válida encontrada.", errors: errors.slice(0, 10) };
  }

  const { data: existing, error: existingError } = await supabase
    .from("learning_skills")
    .select("bncc_code")
    .eq("organization_id", organizationId)
    .not("bncc_code", "is", null);
  if (existingError) return { status: "error", message: "Não foi possível ler o catálogo atual. Tente novamente." };
  const existingCodes = new Set((existing ?? []).map((skill) => String(skill.bncc_code).toUpperCase()));
  const fresh = skills.filter((skill) => !existingCodes.has(skill.code));

  for (let start = 0; start < fresh.length; start += 500) {
    const chunk = fresh.slice(start, start + 500).map((skill) => ({
      organization_id: organizationId,
      name: skill.name,
      normalized_name: skill.name.trim().toLowerCase(),
      bncc_code: skill.code,
      description: skill.description,
      created_by: userId,
    }));
    const { error } = await supabase
      .from("learning_skills")
      .upsert(chunk, { onConflict: "organization_id,normalized_name", ignoreDuplicates: true });
    if (error) return { status: "error", message: "Não foi possível salvar todas as habilidades. Parte delas pode já estar no catálogo; envie o arquivo de novo." };
  }

  revalidatePath("/dashboard/habilidades");
  return {
    status: "success",
    message: `${fresh.length} habilidade(s) adicionada(s) ao catálogo${skills.length - fresh.length ? `; ${skills.length - fresh.length} já existiam` : ""}.`,
    errors: errors.slice(0, 10),
  };
}

export async function copyExamSkillsAction(formData: FormData) {
  const input = z
    .object({ examId: z.guid(), targetVersionId: z.guid(), sourceExamId: z.guid() })
    .parse({
      examId: formData.get("examId"),
      targetVersionId: formData.get("targetVersionId"),
      sourceExamId: formData.get("sourceExamId"),
    });
  const { supabase, organizationId } = await workspaceData();
  const { data: source } = await supabase
    .from("exam_versions")
    .select("id,exams!inner(organization_id)")
    .eq("exam_id", input.sourceExamId)
    .eq("code", "A")
    .eq("exams.organization_id", organizationId)
    .maybeSingle();
  if (!source) redirect(`/dashboard/avaliacoes/${input.examId}/gabarito?habilidades=copia-indisponivel`);

  const { error } = await supabase.rpc("copy_exam_question_skills", {
    p_source_exam_version_id: source.id,
    p_target_exam_version_id: input.targetVersionId,
  });
  if (error) redirect(`/dashboard/avaliacoes/${input.examId}/gabarito?habilidades=copia-indisponivel`);

  revalidatePath(`/dashboard/avaliacoes/${input.examId}/gabarito`);
  redirect(`/dashboard/avaliacoes/${input.examId}/gabarito?habilidades=copiadas`);
}
