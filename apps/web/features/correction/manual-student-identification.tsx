"use client";

import { useMemo, useState } from "react";

export type ManualStudentCandidate = {
  answerSheetId: string;
  fullName: string;
  registrationNumber: string | null;
  callNumber: string | null;
  hasExistingCorrection: boolean;
  canBeSelected: boolean;
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function sortCandidatesForIdentification(candidates: ManualStudentCandidate[], query: string) {
  const term = normalizeSearch(query);
  const matches = term
    ? candidates.filter((candidate) =>
        normalizeSearch(candidate.fullName).includes(term)
        || (candidate.callNumber ?? "").trim() === term
        || normalizeSearch(candidate.registrationNumber ?? "").includes(term))
    : candidates;
  // Quem ainda não tem cartão nesta prova é quase sempre o dono da foto.
  return {
    pending: matches.filter((candidate) => !candidate.hasExistingCorrection),
    corrected: matches.filter((candidate) => candidate.hasExistingCorrection),
  };
}

export function ManualStudentIdentification({
  processingFileId,
  candidates,
  onCompleted,
}: {
  processingFileId: string;
  candidates: ManualStudentCandidate[];
  onCompleted: (answerSheetId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<ManualStudentCandidate | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [photo, setPhoto] = useState<{ url: string | null; error: string }>({ url: null, error: "" });
  const [fullPhoto, setFullPhoto] = useState(false);
  const [rotation, setRotation] = useState(0);

  const { pending, corrected } = useMemo(() => sortCandidatesForIdentification(candidates, query), [candidates, query]);
  const totalPending = useMemo(() => candidates.filter((candidate) => !candidate.hasExistingCorrection).length, [candidates]);

  async function openDialog() {
    setOpen(true);
    setPhoto({ url: null, error: "" });
    try {
      const response = await fetch(`/api/correction/preview?processingFileId=${processingFileId}`, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.url) throw new Error(body?.error || "Não foi possível carregar a foto.");
      setPhoto({ url: body.url, error: "" });
    } catch (reason) {
      setPhoto({ url: null, error: reason instanceof Error ? reason.message : "Não foi possível carregar a foto." });
    }
  }

  function closeDialog() {
    setOpen(false);
    setSelected(null);
    setError("");
    setQuery("");
    setFullPhoto(false);
    setRotation(0);
  }

  async function confirmIdentification() {
    if (!selected) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/correction/dispatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          processingFileId,
          reprocess: true,
          manualAnswerSheetId: selected.answerSheetId,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Não foi possível identificar e corrigir este cartão.");
      const answerSheetId = selected.answerSheetId;
      closeDialog();
      await onCompleted(answerSheetId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível identificar e corrigir este cartão.");
    } finally {
      setSubmitting(false);
    }
  }

  function candidateButton(candidate: ManualStudentCandidate, highlight = false) {
    const isSelected = selected?.answerSheetId === candidate.answerSheetId;
    return (
      <button
        key={candidate.answerSheetId}
        type="button"
        disabled={!candidate.canBeSelected}
        onClick={() => setSelected(candidate)}
        aria-pressed={isSelected}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${isSelected ? "bg-primary-soft ring-1 ring-primary" : highlight ? "bg-success-soft hover:bg-primary-soft" : "hover:bg-surface"} ${candidate.canBeSelected ? "" : "cursor-not-allowed opacity-50"}`}
      >
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-bold text-muted-foreground">
          {candidate.callNumber ? `Nº ${candidate.callNumber}` : "—"}
        </span>
        <span className="min-w-0">
          <strong className="block truncate">{candidate.fullName}</strong>
          <span className="text-xs text-muted-foreground">
            {candidate.registrationNumber ? `Matrícula ${candidate.registrationNumber}` : "Sem matrícula"}
            {candidate.hasExistingCorrection ? " · Já possui correção" : ""}
            {!candidate.canBeSelected ? " · Em processamento" : ""}
          </span>
        </span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void openDialog()}
        className="inline-flex min-h-11 items-center rounded-lg border bg-background px-3 text-sm font-semibold text-primary hover:bg-primary-soft"
      >
        Identificar aluno
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 p-2 sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`identify-title-${processingFileId}`}
          onKeyDown={(event) => { if (event.key === "Escape" && !submitting) closeDialog(); }}
        >
          <section className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background shadow-xl">
            <header className="border-b px-5 py-4">
              <h2 id={`identify-title-${processingFileId}`} className="text-xl font-bold">Identificar aluno</h2>
              <p className="mt-1 text-sm text-muted-foreground">Leia o nome escrito no cartão e escolha o aluno. A foto será corrigida novamente, sem depender do QR Code.</p>
            </header>
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              <div className="flex min-h-0 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{fullPhoto ? "Foto inteira" : "Cabeçalho do cartão (nome do aluno)"}</h3>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setRotation((value) => (value + 90) % 360)} className="min-h-9 rounded-lg border px-3 text-xs font-semibold">Girar</button>
                    <button type="button" onClick={() => setFullPhoto((value) => !value)} className="min-h-9 rounded-lg border px-3 text-xs font-semibold">{fullPhoto ? "Ver só o cabeçalho" : "Ver foto inteira"}</button>
                  </div>
                </div>
                <div className={`mt-2 overflow-auto rounded-lg border bg-surface ${fullPhoto ? "max-h-[60vh]" : "h-56 sm:h-64"}`}>
                  {photo.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- link temporário assinado do Storage
                    <img
                      src={photo.url}
                      alt="Foto do cartão enviado"
                      className="w-full origin-center transition-transform"
                      style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined }}
                    />
                  ) : (
                    <p className="p-4 text-sm text-muted-foreground">{photo.error || "Carregando a foto…"}</p>
                  )}
                </div>
              </div>
              <div className="flex min-h-0 flex-col">
                <label className="text-sm font-semibold" htmlFor={`identify-search-${processingFileId}`}>Buscar aluno</label>
                <input
                  id={`identify-search-${processingFileId}`}
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Nome, nº de chamada ou matrícula"
                  className="mt-1 min-h-11 rounded-lg border bg-background px-3 text-sm"
                />
                <div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border p-2 md:max-h-[50vh]">
                  {candidates.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nenhum aluno desta turma está disponível para esta avaliação.</p>}
                  {candidates.length > 0 && pending.length === 0 && corrected.length === 0 && (
                    <p className="p-3 text-sm text-muted-foreground">Nenhum aluno encontrado para “{query}”.</p>
                  )}
                  {pending.length > 0 && (
                    <div>
                      <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {totalPending === 1 && !query ? "Único aluno ainda sem cartão" : `Ainda sem cartão nesta prova (${pending.length})`}
                      </p>
                      <div className="space-y-1">{pending.map((candidate) => candidateButton(candidate, totalPending === 1 && !query))}</div>
                    </div>
                  )}
                  {corrected.length > 0 && (
                    <div>
                      <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Já corrigidos ({corrected.length})</p>
                      <div className="space-y-1">{corrected.map((candidate) => candidateButton(candidate))}</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <footer className="border-t px-5 py-4">
              {selected && (
                <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-sm">
                  {selected.hasExistingCorrection
                    ? <>Este aluno já possui uma correção. Ao confirmar, a foto atual vai substituir o resultado anterior de <strong>{selected.fullName}</strong>.</>
                    : <>Você está vinculando esta foto a <strong>{selected.fullName}</strong>. Confira o nome no cartão antes de confirmar.</>}
                </p>
              )}
              {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={closeDialog} disabled={submitting} className="min-h-11 rounded-lg border px-4 text-sm font-semibold">Cancelar</button>
                <button type="button" onClick={() => void confirmIdentification()} disabled={!selected || submitting} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting ? "Identificando e corrigindo…" : selected?.hasExistingCorrection ? "Substituir correção e corrigir" : "Confirmar aluno e corrigir"}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
