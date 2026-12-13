"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { demoQuestions, demoReading, evaluateDemoAnswers, studyCards, type DemoOption, type StudyCard } from "./learning-demo";

const options: DemoOption[] = ["A", "B", "C"];
const assignedKey = "corrige-plus-demo-assigned";
const resultKey = "corrige-plus-demo-result";

function DemoHeader({ role }: { role: "student" | "teacher" }) {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link href="/demo" className="flex items-center gap-3 font-bold tracking-tight text-foreground">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-lg text-white" aria-hidden="true">✓</span>
          <span>CORRIGE<span className="text-primary">+</span> <span className="ml-1 text-sm font-medium text-muted-foreground">Aprendizagem</span></span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="rounded-full bg-warning-soft px-3 py-1 font-semibold text-foreground">Demonstração fictícia</span>
          <Link href="/demo" className="font-semibold text-primary underline-offset-4 hover:underline">Trocar acesso</Link>
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl gap-6 px-5 pb-3 text-sm sm:px-8">
        <span className="border-b-2 border-primary pb-2 font-semibold text-primary">{role === "student" ? "Área do aluno" : "Área do professor"}</span>
        <span className="pb-2 text-muted-foreground">5º ano B · Língua Portuguesa</span>
      </div>
    </header>
  );
}

function PracticeCard({ card }: { card: StudyCard }) {
  const [selected, setSelected] = useState<DemoOption | null>(null);
  const [checked, setChecked] = useState(false);
  return (
    <article className="rounded-2xl border border-border bg-background p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">{card.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{card.reason}</p>
        </div>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">Prática sugerida</span>
      </div>
      <p className="mt-5 border-l-2 border-primary bg-surface px-4 py-3 leading-7">{card.text}</p>
      <fieldset className="mt-5">
        <legend className="font-semibold">{card.prompt}</legend>
        <div className="mt-3 grid gap-2">
          {options.map((option) => (
            <label key={option} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${selected === option ? "border-primary bg-primary-soft" : "bg-background hover:bg-surface"}`}>
              <input type="radio" name={`practice-${card.skillId}`} value={option} checked={selected === option} onChange={() => { setSelected(option); setChecked(false); }} className="accent-primary" />
              <span><strong className="mr-2">{option}.</strong>{card.options[option]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" disabled={!selected} onClick={() => setChecked(true)} className="mt-4 min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">Conferir resposta</button>
      {checked && <p role="status" className={`mt-3 rounded-lg p-3 text-sm ${selected === card.correctOption ? "bg-success-soft" : "bg-warning-soft"}`}><strong>{selected === card.correctOption ? "Isso mesmo. " : "Vamos rever. "}</strong>{card.explanation}</p>}
    </article>
  );
}

function StudentArea() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReturnType<typeof evaluateDemoAnswers>>(null);
  const [showIncomplete, setShowIncomplete] = useState(false);
  const [assigned, setAssigned] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setAssigned(sessionStorage.getItem(assignedKey) === "true"), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function checkAnswers() {
    const next = evaluateDemoAnswers(answers);
    if (!next) { setShowIncomplete(true); return; }
    setShowIncomplete(false);
    setResult(next);
    sessionStorage.setItem(resultKey, JSON.stringify({ correct: next.correct, total: next.total, needs: next.recommendations.map((item) => item.skillId) }));
  }

  return (
    <>
      <DemoHeader role="student" />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
          <div>
            <p className="text-sm font-semibold text-primary">Olá, Lia</p>
            <h1 className="mt-2 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Uma leitura curta para começar</h1>
            <p className="mt-3 max-w-2xl text-lg text-muted-foreground">Leia com calma, responda e veja o que pode estudar em seguida.</p>
          </div>
          <aside className="self-start rounded-2xl bg-primary p-5 text-white">
            <p className="text-sm font-semibold text-white/75">Seu plano de hoje</p>
            <p className="mt-3 text-xl font-bold">Leitura e interpretação</p>
            <p className="mt-2 text-sm leading-6 text-white/85">{assigned ? "A professora indicou esta atividade para você." : "Atividade de demonstração disponível para praticar."}</p>
            <p className="mt-5 border-t border-white/25 pt-4 text-sm">3 questões · cerca de 5 minutos</p>
          </aside>
        </div>

        <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
          <div className="space-y-8">
            <article className="overflow-hidden rounded-2xl border border-border bg-background">
              <div className="border-b border-border bg-surface px-5 py-4 sm:px-8">
                <p className="text-sm font-semibold text-primary">Texto para leitura · {demoReading.grade}</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight">{demoReading.title}</h2>
              </div>
              <div className="space-y-5 px-5 py-7 text-lg leading-8 sm:px-8">
                {demoReading.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            </article>

            <section aria-labelledby="questions-heading">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div><p className="text-sm font-semibold text-primary">Agora é sua vez</p><h2 id="questions-heading" className="mt-1 text-2xl font-bold tracking-tight">Responda às questões</h2></div>
                <p className="text-sm text-muted-foreground">Escolha uma alternativa por questão.</p>
              </div>
              <div className="mt-5 space-y-4">
                {demoQuestions.map((question, index) => {
                  const feedback = result?.results.find((item) => item.questionId === question.id);
                  return <fieldset key={question.id} className="rounded-2xl border border-border bg-background p-5 sm:p-6">
                    <legend className="sr-only">Questão {index + 1}</legend>
                    <p className="text-sm font-semibold text-primary">Questão {index + 1}</p>
                    <p className="mt-1 text-lg font-semibold">{question.prompt}</p>
                    <div className="mt-4 grid gap-2">
                      {options.map((option) => <label key={option} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${answers[question.id] === option ? "border-primary bg-primary-soft" : "bg-background hover:bg-surface"}`}>
                        <input type="radio" name={question.id} value={option} checked={answers[question.id] === option} disabled={Boolean(result)} onChange={() => setAnswers((current) => ({ ...current, [question.id]: option }))} className="accent-primary" />
                        <span><strong className="mr-2">{option}.</strong>{question.options[option]}</span>
                      </label>)}
                    </div>
                    {feedback && <p className={`mt-4 rounded-lg p-3 text-sm ${feedback.correct ? "bg-success-soft" : "bg-warning-soft"}`}><strong>{feedback.correct ? "Resposta correta. " : `Resposta esperada: ${question.correctOption}. `}</strong>{feedback.explanation}</p>}
                  </fieldset>;
                })}
              </div>
              {showIncomplete && <p role="alert" className="mt-4 rounded-lg bg-warning-soft p-3 text-sm">Responda às três questões antes de conferir.</p>}
              {!result ? <button type="button" onClick={checkAnswers} className="mt-5 min-h-12 rounded-lg bg-primary px-6 font-semibold text-white hover:bg-primary-hover">Ver resultado e próximos estudos</button> : <button type="button" onClick={() => { setAnswers({}); setResult(null); setShowIncomplete(false); }} className="mt-5 min-h-11 rounded-lg border border-border bg-background px-4 font-semibold text-primary hover:bg-surface">Refazer atividade</button>}
            </section>
          </div>

          <aside className="space-y-4 lg:pt-1">
            <div className="rounded-2xl border border-border bg-background p-5">
              <p className="text-sm font-semibold text-primary">Como funciona</p>
              <ol className="mt-4 space-y-4 text-sm text-muted-foreground">
                <li><strong className="text-foreground">1. Leia o texto.</strong><br />Volte a ele quando precisar.</li>
                <li><strong className="text-foreground">2. Responda.</strong><br />Uma questão de cada vez.</li>
                <li><strong className="text-foreground">3. Pratique.</strong><br />Receba um texto curto para o ponto que merece atenção.</li>
              </ol>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">Esta demonstração usa pessoas e resultados fictícios. Suas respostas não alteram avaliações reais.</p>
          </aside>
        </div>

        {result && <section aria-labelledby="study-heading" className="mt-12 border-t border-border pt-9">
          <p role="status" className="text-sm font-semibold text-primary">Você acertou {result.correct} de {result.total} questões.</p>
          <h2 id="study-heading" className="mt-2 text-3xl font-bold tracking-tight">Seu próximo estudo</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">{result.correct === result.total ? "Você pode avançar para um desafio de interpretação." : "Escolhemos uma prática curta para cada habilidade que precisa de mais atenção."}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">{result.recommendations.map((card) => <PracticeCard key={card.skillId} card={card} />)}</div>
        </section>}
      </main>
    </>
  );
}

function TeacherArea() {
  const [assigned, setAssigned] = useState(false);
  const [studentResult, setStudentResult] = useState<{ correct: number; total: number; needs: string[] } | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAssigned(sessionStorage.getItem(assignedKey) === "true");
      try {
        const stored = sessionStorage.getItem(resultKey);
        if (stored) setStudentResult(JSON.parse(stored));
      } catch { /* A demonstração continua com os dados iniciais. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const leadCard = studentResult?.needs.includes("aprofundamento") ? studyCards.aprofundamento : studentResult?.needs.includes("ideia-principal") ? studyCards["ideia-principal"] : studentResult?.needs.includes("localizar-informacao") ? studyCards["localizar-informacao"] : studyCards["causa-efeito"];

  return (
    <>
      <DemoHeader role="teacher" />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <p className="text-sm font-semibold text-primary">Painel da professora · 5º ano B</p>
        <h1 className="mt-2 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Acompanhe a turma e indique o próximo passo</h1>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">Veja uma necessidade de aprendizagem, confira a proposta e envie uma prática curta para a aluna.</p>

        <div className="mt-9 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-primary p-5 text-white"><p className="text-sm text-white/80">Turma fictícia</p><p className="mt-3 text-3xl font-bold">5º B</p><p className="mt-1 text-sm text-white/80">Língua Portuguesa</p></div>
          <div className="rounded-2xl border border-border bg-background p-5"><p className="text-sm text-muted-foreground">Alunos no exemplo</p><p className="mt-3 text-3xl font-bold">3</p><p className="mt-1 text-sm text-muted-foreground">Perfis para apresentar o fluxo</p></div>
          <div className="rounded-2xl border border-border bg-background p-5"><p className="text-sm text-muted-foreground">Prática em destaque</p><p className="mt-3 text-xl font-bold">Causa e consequência</p><p className="mt-1 text-sm text-muted-foreground">Leitura de textos curtos</p></div>
        </div>

        <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <section aria-labelledby="students-heading" className="overflow-hidden rounded-2xl border border-border bg-background">
            <div className="border-b border-border bg-surface px-5 py-5 sm:px-7"><h2 id="students-heading" className="text-2xl font-bold tracking-tight">Alunos e pontos de atenção</h2><p className="mt-1 text-sm text-muted-foreground">Exemplos para visualizar a indicação de atividades.</p></div>
            <div className="divide-y divide-border">
              {[
                { initials: "LM", name: "Lia Martins", need: studentResult ? studentResult.needs.includes("aprofundamento") ? "Aprofundamento" : leadCard.title : "Causa e consequência", detail: studentResult ? `${studentResult.correct} de ${studentResult.total} nesta prática` : "2 de 4 questões em leitura" },
                { initials: "BR", name: "Bruno Rocha", need: "Ideia principal", detail: "3 de 5 questões em leitura" },
                { initials: "CS", name: "Camila Souza", need: "Localizar informação", detail: "4 de 5 questões em leitura" },
              ].map((student) => <div key={student.name} className="flex flex-wrap items-center gap-4 px-5 py-5 sm:px-7">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{student.initials}</span>
                <div className="min-w-40 flex-1"><p className="font-semibold">{student.name}</p><p className="text-sm text-muted-foreground">{student.detail}</p></div>
                <span className="rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold">{student.need}</span>
              </div>)}
            </div>
          </section>

          <aside className="self-start rounded-2xl border border-border bg-background p-6">
            <p className="text-sm font-semibold text-primary">Sugestão para Lia</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{leadCard.title}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{leadCard.reason} A atividade combina um texto curto, três perguntas e uma prática de reforço.</p>
            <button type="button" onClick={() => { sessionStorage.setItem(assignedKey, "true"); setAssigned(true); }} disabled={assigned} className="mt-6 min-h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-default disabled:bg-success">
              {assigned ? "Atividade indicada para Lia" : "Indicar atividade para Lia"}
            </button>
            <Link href="/demo/aluno" className="mt-4 block text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">Ver a tela do aluno</Link>
          </aside>
        </div>

        <section aria-labelledby="preview-heading" className="mt-9 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold text-primary">Prévia da atividade</p><h2 id="preview-heading" className="mt-1 text-2xl font-bold tracking-tight">{demoReading.title}</h2></div><span className="rounded-full bg-background px-3 py-1 text-sm font-medium">{demoReading.grade} · 3 questões</span></div>
          <p className="mt-4 max-w-3xl leading-7">{demoReading.paragraphs[0]}</p>
          <details className="mt-5 rounded-lg border border-border bg-background p-4"><summary className="cursor-pointer font-semibold text-primary">Ver questões e gabarito desta demonstração</summary><ol className="mt-4 list-inside list-decimal space-y-3 text-sm">{demoQuestions.map((question) => <li key={question.id}>{question.prompt} <strong>Resposta: {question.correctOption}</strong></li>)}</ol></details>
        </section>
        <p className="mt-5 text-xs text-muted-foreground">Dados e indicações fictícios. Esta área não consulta alunos reais nem salva atividades no sistema da escola.</p>
      </main>
    </>
  );
}

export function DemoExperience({ role }: { role: "student" | "teacher" }) {
  return role === "student" ? <StudentArea /> : <TeacherArea />;
}
