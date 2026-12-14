export type ExportResultStatus = {
  status: string;
  result_status?: string | null;
};

const FINAL_RESULT_STATUSES = new Set(["corrected", "manually_changed"]);
const FINAL_SHEET_STATUSES = new Set(["corrected", "confirmed"]);

export function isFinalizedResult(row: ExportResultStatus) {
  return FINAL_RESULT_STATUSES.has(row.result_status || "") || FINAL_SHEET_STATUSES.has(row.status);
}

export function resultStatusLabel(row: ExportResultStatus) {
  const resultStatus = row.result_status;
  if (resultStatus === "corrected") return "Corrigido";
  if (resultStatus === "manually_changed") return "Corrigido manualmente";
  if (resultStatus === "awaiting_upload" || row.status === "generated") return "Não enviado";
  if (resultStatus === "resubmission_required") return "Reenvio necessário";

  return ({
    confirmed: "Confirmado",
    review_required: "Revisão necessária",
    processing: "Processando",
    uploaded: "Recebido",
    queued: "Na fila",
    failed: "Com erro",
    expired: "Expirado",
    purged: "Removido",
  } as Record<string, string>)[row.status] || "Pendente";
}
