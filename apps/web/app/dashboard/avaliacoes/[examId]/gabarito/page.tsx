import Link from "next/link";
import { workspaceData } from "@/features/workspace/data";
import { classNameFromRelation } from "@/features/workspace/class-relation";
import { saveExamQuestionSkillsAction } from "@/features/workspace/actions";

type SkillLink = { question_id: string; learning_skills: { name: string; bncc_code: string | null } | { name: string; bncc_code: string | null }[] | null };

export default async function AnswerKeyPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ habilidades?: string }>;
}) {
  const [{ examId }, query] = await Promise.all([params, searchParams]);
  const { supabase, organizationId } = await workspaceData();
  const { data: exam } = await supabase
    .from("exams")
    .select("id,title,subject,total_questions,total_score,alternatives_count,classes(name)")
    .eq("id", examId)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .single();
  if (!exam) return <main className="p-8">Avaliação não encontrada.</main>;
  const { data: assignedClasses } = await supabase
    .from("exam_classes")
    .select("classes(name)")
    .eq("exam_id", examId);
  const classNames = assignedClasses?.map((item) => classNameFromRelation(item.classes)).filter((name) => name !== "Turma não informada");
  const classLabel = classNames?.length ? classNames.join(", ") : classNameFromRelation(exam.classes);
  const { data: version } = await supabase.from("exam_versions").select("id,name,code").eq("exam_id", examId).eq("code", "A").single();
  const { data: questions } = version
    ? await supabase.from("exam_questions").select("id,question_number,correct_answer,score_value,is_cancelled").eq("exam_version_id", version.id).order("question_number")
    : { data: [] };
  const { data: skillLinks } = version
    ? await supabase.from("exam_question_skills").select("question_id,learning_skills(name,bncc_code)").eq("organization_id", organizationId)
    : { data: [] };
  const skillsByQuestion = new Map<string, { names: string[]; codes: string[] }>();
  for (const link of (skillLinks || []) as SkillLink[]) {
    const relation = Array.isArray(link.learning_skills) ? link.learning_skills[0] : link.learning_skills;
    if (!relation) continue;
    const questionId = link.question_id;
    const current = skillsByQuestion.get(questionId) || { names: [], codes: [] };
    current.names.push(relation.name);
    current.codes.push(relation.bncc_code || "");
    skillsByQuestion.set(questionId, current);
  }
  const { data: storedBlocks } = version
    ? await supabase
        .from("exam_subject_blocks")
        .select("subject,start_question_number,end_question_number,position")
        .eq("exam_version_id", version.id)
        .order("position")
    : { data: [] };
  const subjectBlocks = storedBlocks?.length
    ? storedBlocks
    : [{ subject: exam.subject, start_question_number: 1, end_question_number: exam.total_questions, position: 1 }];
  const alternatives = ["A", "B", "C", "D", "E"].slice(0, exam.alternatives_count || 5);
  return (
    <main className="mx-auto max-w-4xl p-5 sm:p-8 lg:p-10">
      <Link href="/dashboard/avaliacoes" className="text-sm font-semibold text-primary">← Avaliações</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-bold">Gabarito da avaliação</h1><p className="mt-2 text-muted-foreground">{exam.title} · Turma(s): {classLabel} · {exam.subject}</p></div>
        <Link href={`/dashboard/avaliacoes/${examId}/cartoes`} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">Ver cartões</Link>
      </div>
      <section className="mt-8 rounded-xl border border-border bg-background p-5 sm:p-6">
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border pb-4 text-sm">
          <span><span className="text-muted-foreground">Questões:</span> <strong>{exam.total_questions}</strong></span>
          <span><span className="text-muted-foreground">Valor total:</span> <strong>{exam.total_score} pontos</strong></span>
          <span><span className="text-muted-foreground">Versão:</span> <strong>{version?.code || "A"}</strong></span>
          {storedBlocks?.length ? <span><span className="text-muted-foreground">Matérias:</span> <strong>{storedBlocks.length}</strong></span> : null}
        </div>
        {questions?.length ? (
          <div className="mt-5 space-y-6">
            {subjectBlocks.map((block) => {
              const blockQuestions = questions.filter(
                (question) => question.question_number >= block.start_question_number && question.question_number <= block.end_question_number,
              );
              return (
                <section key={block.position} aria-label={`Bloco de ${block.subject}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                    <h2 className="font-bold">{block.subject}</h2>
                    <span className="text-sm text-muted-foreground">
                      Questões {String(block.start_question_number).padStart(2, "0")}–{String(block.end_question_number).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {blockQuestions.map((question) => (
                      <div key={question.question_number} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
                        <span className="font-semibold">Questão {String(question.question_number).padStart(2, "0")}</span>
                        <div className="flex items-center gap-2">
                          {question.is_cancelled ? <span className="rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold">Anulada</span> : <span className="grid size-9 place-items-center rounded-full bg-primary-soft font-bold text-primary">{question.correct_answer}</span>}
                          <span className="text-xs text-muted-foreground">{Number(question.score_value).toFixed(2)} pt</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : <p className="mt-5 rounded-lg bg-warning-soft p-4 text-sm">O gabarito ainda não foi cadastrado para esta avaliação.</p>}
        <p className="mt-5 text-sm text-muted-foreground">Alternativas disponíveis: {alternatives.join(", ")}. Cada questão exibe a resposta correta e o peso aplicado.</p>
      </section>
      <section className="mt-6 rounded-xl border border-border bg-background p-5 sm:p-6" aria-labelledby="skills-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="skills-title" className="text-lg font-bold">Habilidades trabalhadas</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Associe cada questão a uma ou mais habilidades. Escreva uma habilidade por linha; se houver código BNCC, informe-o na linha correspondente.
            </p>
          </div>
          <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">Opcional · pode editar depois</span>
        </div>
        {query.habilidades === "salvas" && <p role="status" className="mt-4 rounded-lg bg-success-soft p-3 text-sm font-medium">Habilidades salvas para esta versão da avaliação.</p>}
        {version && questions?.length ? (
          <form action={saveExamQuestionSkillsAction} className="mt-4">
            <input type="hidden" name="examId" value={examId} />
            <input type="hidden" name="examVersionId" value={version.id} />
            <input type="hidden" name="questionNumbers" value={JSON.stringify(questions.map((question) => question.question_number))} />
            <div className="divide-y divide-border border-y border-border">
              {questions.map((question) => {
                const mapped = skillsByQuestion.get(question.id);
                return (
                  <details key={question.question_number} className="group py-3">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                      <span>Questão {String(question.question_number).padStart(2, "0")}</span>
                      <span className="max-w-[70%] truncate text-right text-xs font-normal text-muted-foreground">
                        {mapped?.names.length ? mapped.names.join(" · ") : "Nenhuma habilidade vinculada"}
                      </span>
                    </summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="text-sm font-medium">
                        Habilidade(s)
                        <textarea name={`skills_${question.question_number}`} defaultValue={mapped?.names.join("\n")} rows={2} maxLength={2200} placeholder="Ex.: Interpretar informações em mapas" className="mt-1 block min-h-16 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
                      </label>
                      <label className="text-sm font-medium">
                        Código(s) BNCC — mesma ordem
                        <textarea name={`bncc_${question.question_number}`} defaultValue={mapped?.codes.join("\n")} rows={2} maxLength={480} placeholder="Opcional; um código por linha" className="mt-1 block min-h-16 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
                      </label>
                    </div>
                  </details>
                );
              })}
            </div>
            <button type="submit" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              Salvar habilidades
            </button>
          </form>
        ) : <p className="mt-4 rounded-lg bg-surface p-4 text-sm text-muted-foreground">Cadastre o gabarito para associar habilidades às questões.</p>}
      </section>
    </main>
  );
}
