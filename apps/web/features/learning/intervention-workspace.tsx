"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ClockCounterClockwiseIcon,
  FilePdfIcon,
  FloppyDiskIcon,
  SparkleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { saveClassInterventionPlanAction, type SaveInterventionState } from "@/features/learning/intervention-actions";
import type { InterventionMetric } from "@/features/learning/intervention-metrics";
import type { InterventionPlan } from "@/features/learning/intervention-schema";

type ClassOption = { id: string; name: string; grade: string; subject: string | null };
type SavedPlan = { id: string; class_id: string; title: string; plan: InterventionPlan; created_at: string; updated_at: string };
type PageText = { page: number; text: string };
type GenerationResponse = { plan?: InterventionPlan; metrics?: InterventionMetric[]; error?: string };
type ReadStatus = "idle" | "reading" | "ready" | "error";

async function extractPdf(data: ArrayBuffer): Promise<PageText[]> {
  const pdfjs = await import("pdfjs-dist/legacy/webpack.mjs");
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  if (pdf.numPages > 20) throw new Error("O PDF passou do limite de 20 páginas. Envie um relatório mais curto.");
  const pages: PageText[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const content = await (await pdf.getPage(pageNumber)).getTextContent();
    const lines = new Map<number, { x: number; text: string }[]>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5]);
      lines.set(y, [...(lines.get(y) ?? []), { x: item.transform[4], text: item.str }]);
    }
    const text = [...lines.entries()].sort(([a], [b]) => b - a)
      .map(([, items]) => items.sort((a, b) => a.x - b.x).map((item) => item.text).join(" "))
      .join("\n");
    pages.push({ page: pageNumber, text });
  }
  return pages;
}

function isValidText(pages: PageText[]) {
  const nonEmpty = pages.filter((page) => page.text.trim());
  const readable = nonEmpty.filter((page) => page.text.trim().length >= 20).length;
  return pages.reduce((sum, page) => sum + page.text.trim().length, 0) >= 300
    && (nonEmpty.length === 0 || readable >= Math.ceil(nonEmpty.length / 2));
}

function percent(value: number) {
  return `${Math.round(value)}%`;
}

export function InterventionWorkspace({
  classes,
  selectedClassId,
  savedPlans,
}: {
  classes: ClassOption[];
  selectedClassId: string;
  savedPlans: SavedPlan[];
}) {
  const [fileName, setFileName] = useState("");
  const [pages, setPages] = useState<PageText[]>([]);
  const [readStatus, setReadStatus] = useState<ReadStatus>("idle");
  const [readError, setReadError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [plan, setPlan] = useState<InterventionPlan | null>(null);
  const [metrics, setMetrics] = useState<InterventionMetric[]>([]);
  const [title, setTitle] = useState("");
  const [planId, setPlanId] = useState("");
  const [actionState, setActionState] = useState<SaveInterventionState>({ status: "idle" });
  const [saving, startSaving] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const generationLock = useRef(false);
  const router = useRouter();
  const selectedClass = classes.find((item) => item.id === selectedClassId);
  const pageCount = pages.length;
  const charCount = pages.reduce((total, page) => total + page.text.length, 0);
  const selectedPlans = savedPlans.filter((item) => item.class_id === selectedClassId);

  function savePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSaving(async () => {
      const result = await saveClassInterventionPlanAction(actionState, formData);
      setActionState(result);
      if (result.status === "success") {
      setFileName("");
      setPages([]);
      setConfirmed(false);
      setReadStatus("idle");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
      }
    });
  }

  async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPages([]);
    setPlan(null);
    setMetrics([]);
    setConfirmed(false);
    setReadError("");
    setGenerateError("");
    setFileName(file?.name ?? "");
    if (!file) { setReadStatus("idle"); return; }
    if (!file.name.toLowerCase().endsWith(".pdf") || file.size > 5 * 1024 * 1024) {
      setReadStatus("error");
      setReadError("Envie um arquivo PDF de até 5 MB.");
      return;
    }
    setReadStatus("reading");
    try {
      const extracted = await extractPdf(await file.arrayBuffer());
      if (!isValidText(extracted)) throw new Error("Não encontramos texto selecionável suficiente. PDFs digitalizados ainda não são aceitos; envie um PDF textual ou revise a extração.");
      setPages(extracted);
      setReadStatus("ready");
    } catch (error) {
      setReadStatus("error");
      setReadError(error instanceof Error ? error.message : "Não foi possível ler este PDF.");
    }
  }

  async function generatePlan() {
    if (generationLock.current || !selectedClassId || !confirmed || !pages.length || !isValidText(pages)) return;
    generationLock.current = true;
    setGenerating(true);
    setGenerateError("");
    try {
      const response = await fetch("/api/learning/intervention", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ classId: selectedClassId, confirmedNoIdentifiers: true, idempotencyKey: crypto.randomUUID(), pages }),
      });
      const payload = await response.json() as GenerationResponse;
      if (!response.ok || !payload.plan) throw new Error(payload.error ?? "Não foi possível gerar o plano agora.");
      setPlan(payload.plan);
      setMetrics(payload.metrics ?? []);
      setPlanId("");
      setTitle(`Plano de intervenção — ${selectedClass?.name ?? "Turma"}`);
    } catch (error) {
      setGenerateError(error instanceof Error ? error.message : "Não foi possível gerar o plano agora.");
    } finally {
      generationLock.current = false;
      setGenerating(false);
    }
  }

  function openSavedPlan(saved: SavedPlan) {
    setPlan(saved.plan);
    setPlanId(saved.id);
    setTitle(saved.title);
    setMetrics([]);
    setGenerateError("");
  }

  function updatePriority(index: number, field: "title" | "rationale", value: string) {
    if (!plan) return;
    setPlan({ ...plan, priorities: plan.priorities.map((priority, current) => current === index ? { ...priority, [field]: value } : priority) });
  }

  function updateAction(index: number, field: "title" | "description" | "support", value: string) {
    if (!plan) return;
    setPlan({ ...plan, actions: plan.actions.map((action, current) => current === index ? { ...action, [field]: value } : action) });
  }

  return (
    <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
      <div className="mb-7">
        <p className="text-sm font-semibold text-primary">Planejamento pedagógico</p>
        <h1 className="mt-1 text-3xl font-bold tracking-[-0.02em]">Plano de intervenção</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">Combine observações da turma e avaliações confirmadas para planejar próximos passos. O plano é uma sugestão para revisão do professor.</p>
      </div>

      {!classes.length ? <section className="rounded-xl border border-border bg-background p-6"><h2 className="font-bold">Cadastre uma turma para começar</h2><p className="mt-1 text-sm text-muted-foreground">O plano será associado a uma turma autorizada da sua instituição.</p></section> : <>
        <section className="rounded-xl border border-border bg-background p-5 sm:p-6" aria-labelledby="report-heading">
          <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary">1</span><div><h2 id="report-heading" className="text-lg font-bold">Relatório e turma</h2><p className="text-sm text-muted-foreground">Selecione a turma, envie o PDF e confira o texto extraído antes da análise.</p></div></div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <form action="/dashboard/acompanhamento" className="max-w-xl">
                <label className="block text-sm font-semibold" htmlFor="intervention-class">Turma</label>
                <select id="intervention-class" name="turma" defaultValue={selectedClassId} onChange={(event) => event.currentTarget.form?.requestSubmit()} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3">
                  {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.grade}</option>)}
                </select>
              </form>
              <div>
                <label htmlFor="intervention-pdf" className="block text-sm font-semibold">Relatório da turma (PDF)</label>
                <input ref={fileRef} id="intervention-pdf" type="file" accept="application/pdf,.pdf" onChange={onFileChange} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:font-semibold file:text-primary" />
                {fileName ? <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><FilePdfIcon size={15} aria-hidden="true" />{fileName}{readStatus === "ready" ? ` · ${pageCount} páginas` : ""}</p> : null}
                {readStatus === "reading" ? <p role="status" className="mt-2 text-sm text-muted-foreground">Lendo PDF no navegador…</p> : null}
                {readError ? <p role="alert" className="mt-2 text-sm text-destructive">{readError}</p> : null}
              </div>
              <aside className="rounded-lg border border-warning bg-warning-soft p-3 text-sm" aria-label="Aviso de privacidade">
                <p className="font-semibold">Privacidade e armazenamento</p>
                <p className="mt-1 text-muted-foreground">O PDF fica no seu navegador e não é enviado ou salvo no Corrige+. O texto revisado é enviado à OpenAI para gerar o plano, com <code>store: false</code>; os registros de monitoramento de abuso do provedor podem ter retenção de até 30 dias.</p>
              </aside>
              {pages.length ? <label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 size-4 accent-primary" /><span>Revisei o texto e confirmei que não contém nomes, matrículas nem outros dados que identifiquem estudantes.</span></label> : null}
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-3"><label htmlFor="intervention-text" className="text-sm font-semibold">Prévia editável do texto</label><span className="text-xs text-muted-foreground">{charCount.toLocaleString("pt-BR")} caracteres</span></div>
              <div className="mt-1 max-h-[28rem] space-y-3 overflow-y-auto rounded-lg border border-border bg-surface p-3">
                {pages.length ? pages.map((page, index) => <div key={page.page}>
                  <label htmlFor={`intervention-page-${page.page}`} className="mb-1 block text-xs font-semibold text-muted-foreground">Página {page.page}</label>
                  <textarea id={`intervention-page-${page.page}`} value={page.text} onChange={(event) => setPages((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, text: event.target.value } : item))} rows={Math.max(4, Math.min(10, page.text.split("\n").length))} className="w-full resize-y rounded-md border border-border bg-background p-3 font-mono text-sm leading-6" />
                </div>) : <p className="py-8 text-center text-sm text-muted-foreground">O texto extraído do PDF aparecerá aqui para revisão. Ele não é guardado quando você sai desta página.</p>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Evite incluir nomes de estudantes. Limite: 20 páginas e 30 mil caracteres.</p>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">As evidências numéricas consideram apenas provas confirmadas e grupos de pelo menos 5 estudantes.</p>
            <button type="button" onClick={generatePlan} disabled={!confirmed || !isValidText(pages) || generating} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"><SparkleIcon size={18} aria-hidden="true" />{generating ? "Gerando plano…" : "Gerar plano"}</button>
          </div>
          {generateError ? <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-destructive"><WarningCircleIcon size={18} aria-hidden="true" className="mt-0.5 shrink-0" />{generateError} Seu texto revisado continua nesta página; nenhuma nova tentativa será feita sem seu clique.</p> : null}
        </section>

        {plan && !metrics.length ? <p className="mt-5 rounded-lg border border-border bg-surface p-4 text-sm text-muted-foreground">Nenhum agregado de prova com pelo menos cinco estudantes distintos ficou disponível nesta análise. O plano usa somente as evidências textuais revisadas.</p> : null}
        {metrics.length ? <section className="mt-5 rounded-xl border border-border bg-background p-5 sm:p-6" aria-labelledby="evidence-heading">
          <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary">2</span><div><h2 id="evidence-heading" className="text-lg font-bold">Evidências agregadas da turma</h2><p className="text-sm text-muted-foreground">Resultados de avaliações confirmadas. Instrumentos distintos não são comparáveis automaticamente.</p></div></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map((metric) => <article key={`${metric.kind}-${metric.source_ref}-${metric.skill_ref ?? "assessment"}`} className="rounded-lg border border-border p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{metric.kind === "skill" ? metric.bncc_code ?? "Habilidade" : "Avaliação"}</p>
            <h3 className="mt-1 font-semibold">{metric.skill ?? metric.subject}</h3>
            <div className="mt-3 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-strong"><div className="h-full rounded-full bg-primary" style={{ width: `${metric.correct_rate}%` }} /></div><span className="w-12 text-right text-sm font-semibold tabular-nums">{percent(metric.correct_rate)}</span></div>
            <p className="mt-2 text-xs text-muted-foreground">{metric.student_count} estudantes · {metric.question_count} questões · {metric.assessment}{metric.date ? ` · ${new Intl.DateTimeFormat("pt-BR").format(new Date(`${metric.date}T12:00:00`))}` : ""}</p>
          </article>)}</div>
          <p className="mt-3 text-xs text-muted-foreground">Questões anuladas não entram no cálculo; respostas em branco ou múltiplas contam como não corretas. Questões ligadas a várias habilidades dividem igualmente seu peso.</p>
        </section> : null}

        {plan ? <section className="mt-5 rounded-xl border border-border bg-background p-5 sm:p-6" aria-labelledby="plan-heading">
          <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary">{metrics.length ? 3 : 2}</span><div><h2 id="plan-heading" className="text-lg font-bold">Plano de intervenção</h2><p className="text-sm text-muted-foreground">Revise as sugestões antes de salvar. O plano não substitui a avaliação profissional do professor.</p></div></div>
          <form onSubmit={savePlan} className="mt-5 space-y-5">
            <input type="hidden" name="classId" value={selectedClassId} />
            <input type="hidden" name="planId" value={planId} />
            <input type="hidden" name="plan" value={JSON.stringify(plan)} />
            <div><label htmlFor="plan-title" className="text-sm font-semibold">Título</label><input id="plan-title" name="title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3" /></div>
            <div><label htmlFor="plan-summary" className="text-sm font-semibold">Síntese</label><textarea id="plan-summary" value={plan.summary} onChange={(event) => setPlan({ ...plan, summary: event.target.value })} required rows={3} maxLength={1600} className="mt-1 w-full rounded-lg border border-border bg-background p-3 text-sm leading-6" /></div>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3"><h3 className="font-semibold">Prioridades e evidências</h3>{plan.priorities.map((priority, index) => <article key={index} className="space-y-2 rounded-lg border border-border p-3">
                <input aria-label={`Prioridade ${index + 1}`} value={priority.title} onChange={(event) => updatePriority(index, "title", event.target.value)} required maxLength={160} className="min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm font-semibold" />
                <textarea aria-label={`Justificativa da prioridade ${index + 1}`} value={priority.rationale} onChange={(event) => updatePriority(index, "rationale", event.target.value)} required rows={3} maxLength={900} className="w-full rounded-md border border-border bg-background p-3 text-sm" />
                {priority.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex} className="rounded-md bg-warning-soft p-2 text-xs text-muted-foreground">Fonte: {evidence.source_type === "report_pdf" ? `PDF, página ${evidence.page}` : `avaliação ${evidence.source_ref}`} · {evidence.detail}</p>)}
              </article>)}</div>
              <div className="space-y-4">
                <div><h3 className="font-semibold">Objetivos</h3><div className="mt-2 space-y-2">{plan.objectives.map((objective, index) => <textarea key={index} aria-label={`Objetivo ${index + 1}`} value={objective} onChange={(event) => setPlan({ ...plan, objectives: plan.objectives.map((item, current) => current === index ? event.target.value : item) })} required rows={2} maxLength={320} className="w-full rounded-md border border-border bg-background p-3 text-sm" />)}</div></div>
                <div><h3 className="font-semibold">Ações e apoios</h3><div className="mt-2 space-y-3">{plan.actions.map((action, index) => <article key={index} className="space-y-2 rounded-lg border border-border p-3"><input aria-label={`Ação ${index + 1}`} value={action.title} onChange={(event) => updateAction(index, "title", event.target.value)} required maxLength={160} className="min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm font-semibold" /><textarea aria-label={`Descrição da ação ${index + 1}`} value={action.description} onChange={(event) => updateAction(index, "description", event.target.value)} required rows={2} maxLength={900} className="w-full rounded-md border border-border bg-background p-3 text-sm" /><textarea aria-label={`Apoios da ação ${index + 1}`} value={action.support} onChange={(event) => updateAction(index, "support", event.target.value)} required rows={2} maxLength={500} className="w-full rounded-md border border-border bg-background p-3 text-sm" /></article>)}</div></div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="follow-indicator" className="text-sm font-semibold">Indicador de acompanhamento</label><textarea id="follow-indicator" value={plan.follow_up.indicator} onChange={(event) => setPlan({ ...plan, follow_up: { ...plan.follow_up, indicator: event.target.value } })} required rows={2} maxLength={500} className="mt-1 w-full rounded-lg border border-border bg-background p-3 text-sm" /></div><div><label htmlFor="follow-period" className="text-sm font-semibold">Prazo sugerido</label><input id="follow-period" value={plan.follow_up.suggested_period} onChange={(event) => setPlan({ ...plan, follow_up: { ...plan.follow_up, suggested_period: event.target.value } })} required maxLength={100} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div></div>
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p aria-live="polite" className={`text-sm ${actionState.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>{actionState.message ?? "O relatório e seu texto não serão salvos junto ao plano."}</p>
              <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-white hover:bg-primary-hover disabled:opacity-50"><FloppyDiskIcon size={18} aria-hidden="true" />{saving ? "Salvando…" : planId ? "Salvar alterações" : "Salvar plano"}</button>
            </div>
          </form>
        </section> : null}

        <section className="mt-6 rounded-xl border border-border bg-background" aria-labelledby="history-heading">
          <div className="flex items-center gap-3 border-b border-border p-5"><span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary"><ClockCounterClockwiseIcon size={19} aria-hidden="true" /></span><div><h2 id="history-heading" className="font-bold">Histórico da turma</h2><p className="text-sm text-muted-foreground">Planos salvos que podem ser reabertos e editados.</p></div></div>
          {selectedPlans.length ? <ul className="divide-y divide-border">{selectedPlans.map((saved) => <li key={saved.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{saved.title}</p><p className="mt-1 text-xs text-muted-foreground">Atualizado em {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(saved.updated_at))}</p></div><button type="button" onClick={() => openSavedPlan(saved)} className="min-h-10 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface">Abrir para editar</button></li>)}</ul> : <p className="p-5 text-sm text-muted-foreground">Ainda não há planos salvos para esta turma.</p>}
        </section>
      </>}
    </main>
  );
}
