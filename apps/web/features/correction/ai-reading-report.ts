import { jsPDF } from "jspdf";

export type AIReadAnswer = {
  question_number: number;
  answer: string | null;
  status: "answered" | "blank" | "multiple" | "uncertain";
  note: string;
};

export type AIReadResult = {
  reader_source: "openai" | "ollama";
  model: string;
  student_name: string | null;
  name_status: "readable" | "unreadable" | "ambiguous";
  answers: AIReadAnswer[];
  status: "completed" | "review_required";
  preliminary_score: number | null;
  correct_count: number | null;
  score_note: string;
};

export type AIReportFile = {
  file_name: string;
  status: string;
  error_message: string | null;
  ai_read_result: AIReadResult | null;
};

const statusLabels: Record<AIReadAnswer["status"], string> = {
  answered: "Lida",
  blank: "Em branco",
  multiple: "Múltiplas marcações",
  uncertain: "Incerta",
};

export function createAIReadingPdf(files: AIReportFile[], title: string) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("Relatório de leitura por IA", 15, 18);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(title, 15, 25, { maxWidth: 180 });
  pdf.text("Resultados preliminares. Não vinculados ao cadastro de alunos nem às notas oficiais.", 15, 31, { maxWidth: 180 });

  let y = 42;
  for (const [index, file] of files.entries()) {
    if (index > 0 && y > 250) {
      pdf.addPage();
      y = 18;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(file.file_name.slice(0, 100), 15, y, { maxWidth: 180 });
    y += 6;
    const result = file.ai_read_result;
    if (!result) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(file.error_message || "Sem leitura disponível.", 15, y, { maxWidth: 180 });
      y += 7;
      continue;
    }
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    const name = result.student_name || (result.name_status === "ambiguous" ? "Nome ambíguo" : "Nome não identificado");
    pdf.text(`Nome lido: ${name}`, 15, y, { maxWidth: 180 });
    y += 5;
    pdf.text(
      result.preliminary_score === null
        ? `Nota preliminar: não calculada. ${result.score_note}`
        : `Nota preliminar: ${result.preliminary_score.toFixed(2)} · ${result.correct_count ?? 0} acertos. Confira antes de usar.`,
      15,
      y,
      { maxWidth: 180 },
    );
    y += 5;
    const answers = [...result.answers].sort((a, b) => a.question_number - b.question_number);
    for (const answer of answers) {
      if (y > 278) {
        pdf.addPage();
        y = 18;
      }
      const value = answer.answer ? `Alternativa ${answer.answer}` : statusLabels[answer.status];
      const note = answer.note ? ` — ${answer.note}` : "";
      pdf.text(`${answer.question_number}. ${value}${note}`, 17, y, { maxWidth: 178 });
      y += 4.5;
    }
    if (result.status === "review_required") {
      pdf.setFont("helvetica", "bold");
      pdf.text("Revisão humana recomendada.", 15, y, { maxWidth: 180 });
      pdf.setFont("helvetica", "normal");
      y += 6;
    } else {
      y += 4;
    }
  }

  return pdf;
}
