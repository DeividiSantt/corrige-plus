import type { workspaceData } from "@/features/workspace/data";
import { parseSkillResultRow, type SkillResultRow } from "@/features/learning/difficulty-map";

type Supabase = Awaited<ReturnType<typeof workspaceData>>["supabase"];

export type SkillInfo = { id: string; name: string; bnccCode: string | null };
export type ExamInfo = { id: string; title: string; subject: string; examDate: string | null };

const PAGE = 1000;

/** Lê todas as linhas de `student_skill_results` (a RPC respeita a RLS do usuário). */
export async function loadSkillResults(
  supabase: Supabase,
  organizationId: string,
  filter: { classId?: string; studentId?: string } = {},
): Promise<{ rows: SkillResultRow[]; error: string | null }> {
  const rows: SkillResultRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .rpc("student_skill_results", {
        p_organization_id: organizationId,
        p_class_id: filter.classId ?? null,
        p_student_id: filter.studentId ?? null,
      })
      .range(from, from + PAGE - 1);
    if (error) return { rows, error: error.message };
    const page = (data ?? []) as Parameters<typeof parseSkillResultRow>[0][];
    rows.push(...page.map(parseSkillResultRow));
    if (page.length < PAGE) return { rows, error: null };
  }
}

export async function loadSkills(supabase: Supabase, organizationId: string, ids: string[]) {
  const map = new Map<string, SkillInfo>();
  const unique = [...new Set(ids)];
  for (let start = 0; start < unique.length; start += 200) {
    const { data } = await supabase
      .from("learning_skills")
      .select("id,name,bncc_code")
      .eq("organization_id", organizationId)
      .in("id", unique.slice(start, start + 200));
    for (const skill of data ?? []) map.set(skill.id, { id: skill.id, name: skill.name, bnccCode: skill.bncc_code });
  }
  return map;
}

export async function loadExams(supabase: Supabase, organizationId: string, ids: string[]) {
  const map = new Map<string, ExamInfo>();
  const unique = [...new Set(ids)];
  for (let start = 0; start < unique.length; start += 200) {
    const { data } = await supabase
      .from("exams")
      .select("id,title,subject,exam_date")
      .eq("organization_id", organizationId)
      .in("id", unique.slice(start, start + 200));
    for (const exam of data ?? []) map.set(exam.id, { id: exam.id, title: exam.title, subject: exam.subject, examDate: exam.exam_date });
  }
  return map;
}

export type RowFilter = { examId?: string; subject?: string; from?: string; to?: string };

/** Aplica os filtros de avaliação, matéria e período às linhas de resultado. */
export function filterSkillRows(rows: SkillResultRow[], exams: Map<string, ExamInfo>, filter: RowFilter) {
  return rows.filter((row) => {
    if (filter.examId && row.examId !== filter.examId) return false;
    if (filter.subject && exams.get(row.examId)?.subject !== filter.subject) return false;
    if (filter.from && (row.assessedOn ?? "") < filter.from) return false;
    if (filter.to && (row.assessedOn ?? "9999-12-31") > filter.to) return false;
    return true;
  });
}

export function isDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export function isUuid(value: string | undefined): value is string {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value));
}
