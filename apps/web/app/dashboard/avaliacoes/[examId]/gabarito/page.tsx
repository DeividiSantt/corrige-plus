import Link from "next/link";
import { workspaceData } from "@/features/workspace/data";
import { classNameFromRelation } from "@/features/workspace/class-relation";
import { saveExamQuestionSkillsAction } from "@/features/workspace/actions";
import { copyExamSkillsAction } from "@/features/learning/skill-actions";
import { SkillPicker, type CatalogSkill } from "@/features/learning/skill-picker";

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
  const questionIds = (questions || []).map((question) => question.id);
  const [{ data: skillLinks }, { data: catalogRows }, { data: copyCandidates }] = await Promise.all([
    questionIds.length
      ? supabase.from("exam_question_skills").select("question_id,learning_skills(name,bncc_code)").in("question_id", questionIds)
      : Promise.resolve({ data: [] }),
    supabase.from("learning_skills").select("name,bncc_code").eq("organization_id", organizationId).order("name").limit(5000),
    supabase
      .from("exams")
      .select("id,title,created_at")
      .eq("organization_id", organizationId)
      .eq("total_questions", exam.total_questions)
      .neq("id", examId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const catalog: CatalogSkill[] = (catalogRows || []).map((skill) => ({ name: skill.name, bnccCode: skill.bncc_code }));
  const skillsByQuestion = new Map<string, CatalogSkill[]>();
  for (const link of (skillLinks || []) as SkillLink[]) {
    const relation = Array.isArray(link.learning_skills) ? link.learning_skills[0] : link.learning_skills;
    if (!relation) continue;
    const current = skillsByQuestion.get(link.question_id) || [];
    current.push({ name: relation.name, bnccCode: relation.bncc_code });
    skillsByQuestion.set(link.question_id, current);
  }
  const unmappedCount = (questions || []).filter((question) => !question.is_cancelled && !skillsByQuestion.get(question.id)?.length).length;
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
              Associe cada questão a uma ou mais habilidades do catálogo da escola. Elas alimentam o mapa de dificuldades de cada aluno.
            </p>
          </div>
          <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">Opcional · pode editar depois</span>
        </div>
        {query.habilidades === "salvas" && <p role="status" className="mt-4 rounded-lg bg-success-soft p-3 text-sm font-medium">Habilidades salvas para esta versão da avaliação.</p>}
        {query.habilidades === "copiadas" && <p role="status" className="mt-4 rounded-lg bg-success-soft p-3 text-sm font-medium">Habilidades copiadas da outra avaliação. Revise e ajuste se precisar.</p>}
        {query.habilidades === "copia-indisponivel" && <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-sm font-medium">Não foi possível copiar: a avaliação escolhida precisa ter o mesmo número de questões e você precisa poder editar esta avaliação.</p>}
        {version && questions?.length && unmappedCount > 0 ? (
          <p className="mt-4 rounded-lg bg-warning-soft p-3 text-sm">
            <strong>{unmappedCount} {unmappedCount === 1 ? "questão está" : "questões estão"} sem habilidade.</strong> Elas não entram no mapa de dificuldades dos alunos.
          </p>
        ) : null}
        {version && questions?.length && copyCandidates?.length ? (
          <form action={copyExamSkillsAction} className="mt-4 flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-end">
            <input type="hidden" name="examId" value={examId} />
            <input type="hidden" name="targetVersionId" value={version.id} />
            <label className="min-w-0 flex-1 text-sm font-medium">
              Copiar habilidades de outra avaliação ({exam.total_questions} questões)
              <select name="sourceExamId" required defaultValue="" className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 font-normal">
                <option value="" disabled>Selecione a avaliação</option>
                {copyCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}
              </select>
            </label>
            <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">Copiar (substitui as atuais)</button>
          </form>
        ) : null}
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
                      <span className={`max-w-[70%] truncate text-right text-xs font-normal ${mapped?.length || question.is_cancelled ? "text-muted-foreground" : "text-warning"}`}>
                        {question.is_cancelled ? "Anulada" : mapped?.length ? mapped.map((skill) => skill.name).join(" · ") : "Sem habilidade"}
                      </span>
                    </summary>
                    <div className="mt-3">
                      <SkillPicker questionNumber={question.question_number} catalog={catalog} initial={mapped || []} />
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
