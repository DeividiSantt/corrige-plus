"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppOrigin } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { workspaceData } from "@/features/workspace/data";
import { ACTIVE_ORGANIZATION_COOKIE } from "@/features/workspace/data";

export type SchoolInvitationActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export type SchoolProfileActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

const invitationSchema = z.object({
  fullName: z.string().trim().min(2, "Informe o nome do professor.").max(160),
  email: z.email("Informe um e-mail válido.").transform((value) => value.toLowerCase()),
  classIds: z.array(z.guid()).max(60, "Selecione até 60 turmas.").default([]),
  subjects: z
    .string()
    .optional()
    .transform((value) =>
      [...new Set((value ?? "").split(/[,;\n]/).map((item) => item.trim()).filter(Boolean))].slice(0, 20),
    )
    .refine((items) => items.every((item) => item.length <= 120), "Cada matéria deve ter até 120 caracteres."),
});

const schoolProfileSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da instituição.").max(160),
  city: z.string().trim().max(120, "Informe uma cidade com até 120 caracteres.").optional(),
  contactEmail: z
    .string()
    .trim()
    .transform((value) => value.toLowerCase())
    .refine((value) => !value || z.email().safeParse(value).success, "Informe um e-mail válido."),
});

function validationError(error: z.ZodError): SchoolInvitationActionState {
  return {
    status: "error",
    message: "Confira os campos destacados.",
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

function schoolProfileValidationError(error: z.ZodError): SchoolProfileActionState {
  return {
    status: "error",
    message: "Confira os campos destacados.",
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

export async function updateSchoolProfileAction(
  _previousState: SchoolProfileActionState,
  formData: FormData,
): Promise<SchoolProfileActionState> {
  const parsed = schoolProfileSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return schoolProfileValidationError(parsed.error);

  const { supabase, organizationId, profile } = await workspaceData();
  if (profile.role !== "organization_admin" && profile.role !== "platform_admin") {
    return { status: "error", message: "Somente a coordenação pode cadastrar os dados da instituição." };
  }

  const { error } = await supabase
    .from("organizations")
    .update({
      name: parsed.data.name,
      city: parsed.data.city || null,
      contact_email: parsed.data.contactEmail || null,
    })
    .eq("id", organizationId);

  if (error) {
    return { status: "error", message: "Não foi possível salvar os dados da instituição. Tente novamente." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/escola");
  return { status: "success", message: "Instituição cadastrada com sucesso." };
}

export async function inviteTeacherAction(
  _previousState: SchoolInvitationActionState,
  formData: FormData,
): Promise<SchoolInvitationActionState> {
  const parsed = invitationSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    classIds: formData.getAll("classIds").map(String),
    subjects: formData.get("subjects") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  const { supabase, organizationId, profile, userId } = await workspaceData();
  if (profile.role !== "organization_admin" && profile.role !== "platform_admin") {
    return { status: "error", message: "Somente a coordenação da escola pode convidar professores." };
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return {
      status: "error",
      message: "O envio de convites ainda não foi configurado. Adicione a chave administrativa do Supabase no servidor.",
    };
  }

  let classIds: string[] = [];
  if (parsed.data.classIds.length) {
    const { data: validClasses } = await supabase
      .from("classes")
      .select("id")
      .eq("organization_id", organizationId)
      .in("id", parsed.data.classIds);
    classIds = (validClasses ?? []).map((item) => item.id);
  }

  const token = crypto.randomUUID();
  const { error: invitationError } = await admin.from("school_invitations").insert({
    organization_id: organizationId,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    invited_by: userId,
    token,
    class_ids: classIds,
    subjects: parsed.data.subjects,
  });

  if (invitationError) {
    if (invitationError.code === "23505") {
      return { status: "error", message: "Já existe um convite pendente para este e-mail." };
    }
    return { status: "error", message: "Não foi possível preparar o convite. Tente novamente." };
  }

  const invitationPath = `/convite?token=${encodeURIComponent(token)}`;
  const redirectTo = `${getAppOrigin()}/auth/confirm?next=${encodeURIComponent(invitationPath)}`;
  const authClient = await createClient();
  const { error: existingAccountError } = await authClient.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  });

  if (!existingAccountError) {
    revalidatePath("/dashboard/escola");
    return { status: "success", message: `Convite enviado para ${parsed.data.email}. A pessoa só precisa confirmar a entrada na instituição.` };
  }

  const { error: emailError } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    redirectTo,
    data: { full_name: parsed.data.fullName },
  });

  if (emailError) {
    await admin.from("school_invitations").delete().eq("token", token);
    return { status: "error", message: "Não foi possível enviar o e-mail de convite. Confira a configuração de e-mail do Supabase." };
  }

  revalidatePath("/dashboard/escola");
  return { status: "success", message: `Convite enviado para ${parsed.data.email}.` };
}

export async function acceptSchoolInvitationAction(token: string) {
  const tokenCheck = z.string().uuid().safeParse(token);
  if (!tokenCheck.success) return { status: "error" as const, message: "Convite inválido." };
  const { userId } = await workspaceData();
  let admin;
  try { admin = createAdminClient(); } catch { return { status: "error" as const, message: "Não foi possível confirmar o convite no servidor." }; }
  const { data: authUser } = await admin.auth.admin.getUserById(userId);
  const email = authUser.user?.email?.toLowerCase();
  if (!email) return { status: "error" as const, message: "Não foi possível identificar a conta convidada." };
  const { data: invitation } = await admin
    .from("school_invitations")
    .select("id,organization_id,full_name,email,status,expires_at,invited_by,class_ids,subjects")
    .eq("token", tokenCheck.data)
    .maybeSingle();
  if (!invitation || invitation.status !== "pending" || new Date(invitation.expires_at) < new Date() || invitation.email.toLowerCase() !== email) {
    return { status: "error" as const, message: "Este convite não está mais disponível para esta conta." };
  }
  const { data: existingMembership } = await admin
    .from("organization_memberships")
    .select("id")
    .eq("organization_id", invitation.organization_id)
    .eq("user_id", userId)
    .maybeSingle();
  // Quem já é membro mantém o papel atual; o convite só reativa o acesso.
  const { error: membershipError } = existingMembership
    ? await admin.from("organization_memberships").update({ status: "active" }).eq("id", existingMembership.id)
    : await admin.from("organization_memberships").insert({
        organization_id: invitation.organization_id,
        user_id: userId,
        full_name: invitation.full_name,
        role: "teacher",
      });
  if (membershipError) return { status: "error" as const, message: "Não foi possível vincular sua conta à instituição." };
  const invitedClassIds: string[] = invitation.class_ids ?? [];
  if (invitedClassIds.length) {
    const subject = invitation.subjects?.length === 1 ? invitation.subjects[0] : null;
    await admin.from("class_teachers").upsert(
      invitedClassIds.map((classId) => ({
        class_id: classId,
        user_id: userId,
        organization_id: invitation.organization_id,
        subject,
        created_by: invitation.invited_by,
      })),
      { onConflict: "class_id,user_id", ignoreDuplicates: true },
    );
  }
  await admin.from("school_invitations").update({ status: "accepted", accepted_at: new Date().toISOString() }).eq("id", invitation.id);
  return { status: "success" as const, organizationId: invitation.organization_id };
}

export type AcceptSchoolInvitationState = { status: "idle" | "error"; message?: string };

export async function acceptSchoolInvitationFormAction(_state: AcceptSchoolInvitationState, formData: FormData): Promise<AcceptSchoolInvitationState> {
  const result = await acceptSchoolInvitationAction(String(formData.get("token") || ""));
  if (result.status === "error") return result;
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ORGANIZATION_COOKIE, result.organizationId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}

function escolaRedirect(message: string, kind: "ok" | "erro"): never {
  redirect(`/dashboard/escola?${kind}=${encodeURIComponent(message)}`);
}

async function requireSchoolAdmin() {
  let workspace;
  try {
    workspace = await workspaceData();
  } catch {
    redirect("/login");
  }
  if (workspace.profile.role !== "organization_admin" && workspace.profile.role !== "platform_admin") {
    escolaRedirect("Somente a coordenação pode gerenciar a equipe.", "erro");
  }
  return workspace;
}

const memberAccessSchema = z.object({
  userId: z.guid(),
  role: z.enum(["teacher", "organization_admin"]),
  status: z.enum(["active", "inactive"]),
});

export async function setMemberAccessAction(formData: FormData) {
  const parsed = memberAccessSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
    status: formData.get("status"),
  });
  if (!parsed.success) escolaRedirect("Dados inválidos.", "erro");
  const input = parsed.data!;
  const { supabase, organizationId, userId } = await requireSchoolAdmin();
  if (input.userId === userId) escolaRedirect("Você não pode alterar o próprio acesso.", "erro");

  const { error } = await supabase.rpc("set_organization_member_access", {
    p_organization_id: organizationId,
    p_user_id: input.userId,
    p_role: input.role,
    p_status: input.status,
  });
  if (error) {
    escolaRedirect(
      error.message.includes("active coordinator")
        ? "A escola precisa manter ao menos uma pessoa ativa na coordenação."
        : "Não foi possível atualizar o acesso. Tente novamente.",
      "erro",
    );
  }
  revalidatePath("/dashboard/escola");
  escolaRedirect("Acesso atualizado.", "ok");
}

const classTeacherSchema = z.object({
  classId: z.guid(),
  userId: z.guid(),
  subject: z.string().trim().max(120).optional(),
  operation: z.enum(["link", "unlink"]),
});

export async function setClassTeacherAction(formData: FormData) {
  const parsed = classTeacherSchema.safeParse({
    classId: formData.get("classId"),
    userId: formData.get("userId"),
    subject: formData.get("subject") || undefined,
    operation: formData.get("operation"),
  });
  if (!parsed.success) escolaRedirect("Escolha uma turma válida.", "erro");
  const input = parsed.data!;
  const { supabase, organizationId, userId } = await requireSchoolAdmin();

  const { error } =
    input.operation === "link"
      ? await supabase.from("class_teachers").insert({
          class_id: input.classId,
          user_id: input.userId,
          organization_id: organizationId,
          subject: input.subject || null,
          created_by: userId,
        })
      : await supabase
          .from("class_teachers")
          .delete()
          .eq("class_id", input.classId)
          .eq("user_id", input.userId)
          .eq("organization_id", organizationId);
  if (error) {
    escolaRedirect(
      error.code === "23505" ? "O professor já está vinculado a essa turma." : "Não foi possível atualizar o vínculo. O professor precisa estar ativo na escola.",
      "erro",
    );
  }
  revalidatePath("/dashboard/escola");
  escolaRedirect(input.operation === "link" ? "Professor vinculado à turma." : "Vínculo removido.", "ok");
}
