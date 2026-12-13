import * as XLSX from "xlsx";
import { workspaceData } from "@/features/workspace/data";
import { buildDifficultyMap, DIFFICULTY_LABELS, summarizeBySkill, TREND_LABELS } from "@/features/learning/difficulty-map";
import { filterSkillRows, isDate, isUuid, loadExams, loadSkillResults, loadSkills } from "@/features/learning/skill-dashboard-data";

export const dynamic = "force-dynamic";

function safeFileName(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "turma";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const classId = url.searchParams.get("turma") ?? undefined;
  if (!isUuid(classId)) return new Response("Turma inválida.", { status: 400 });

  let workspace;
  try {
    workspace = await workspaceData();
  } catch {
    return new Response("Sessão expirada.", { status: 401 });
  }
  const { supabase, organizationId } = workspace;

  const [classResult, studentsResult, results] = await Promise.all([
    supabase.from("classes").select("id,name").eq("id", classId).eq("organization_id", organizationId).maybeSingle(),
    supabase
      .from("students")
      .select("id,full_name,registration_number")
      .eq("organization_id", organizationId)
      .eq("class_id", classId)
      .eq("status", "active")
      .is("deleted_at", null)
      .order("full_name"),
    loadSkillResults(supabase, organizationId, { classId }),
  ]);
  if (!classResult.data) return new Response("Turma não encontrada.", { status: 404 });
  if (results.error) return new Response("Não foi possível carregar os resultados.", { status: 500 });

  const exams = await loadExams(supabase, organizationId, results.rows.map((row) => row.examId));
  const examId = url.searchParams.get("avaliacao") ?? undefined;
  const from = url.searchParams.get("de") ?? undefined;
  const to = url.searchParams.get("ate") ?? undefined;
  const rows = filterSkillRows(results.rows, exams, {
    examId: isUuid(examId) ? examId : undefined,
    subject: url.searchParams.get("materia") || undefined,
    from: isDate(from) ? from : undefined,
    to: isDate(to) ? to : undefined,
  });
  const statuses = buildDifficultyMap(rows);
  const skills = await loadSkills(supabase, organizationId, statuses.map((status) => status.skillId));
  const skillIds = summarizeBySkill(statuses).map((summary) => summary.skillId);
  const byKey = new Map(statuses.map((status) => [`${status.studentId}:${status.skillId}`, status]));

  const skillLabel = (id: string) => skills.get(id)?.name ?? "Habilidade";
  const matrix = [
    ["Aluno", "Matrícula", ...skillIds.map(skillLabel)],
    ...(studentsResult.data ?? []).map((student) => [
      student.full_name,
      student.registration_number,
      ...skillIds.map((skillId) => {
        const status = byKey.get(`${student.id}:${skillId}`);
        if (!status) return "";
        return status.level === "insufficient"
          ? DIFFICULTY_LABELS.insufficient
          : `${Math.round(status.percentage ?? 0)}% · ${DIFFICULTY_LABELS[status.level]}`;
      }),
    ]),
  ];

  const detail = [
    ["Aluno", "Habilidade", "Código BNCC", "Acerto (%)", "Questões", "Avaliações", "Situação", "Tendência"],
    ...statuses.map((status) => {
      const student = studentsResult.data?.find((item) => item.id === status.studentId);
      const skill = skills.get(status.skillId);
      return [
        student?.full_name ?? "",
        skill?.name ?? "",
        skill?.bnccCode ?? "",
        status.percentage === null ? "" : Math.round(status.percentage * 10) / 10,
        status.sampleSize,
        status.exams,
        DIFFICULTY_LABELS[status.level],
        TREND_LABELS[status.trend],
      ];
    }),
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(matrix), "Matriz");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(detail), "Detalhe");
  const buffer: Buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="habilidades-${safeFileName(classResult.data.name)}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
