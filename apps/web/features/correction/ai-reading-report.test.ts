import { describe, expect, it } from "vitest";
import { createAIReadingPdf } from "./ai-reading-report";

describe("AI reading PDF", () => {
  it("gera um relatório do lote separado de resultados oficiais", () => {
    const pdf = createAIReadingPdf([{
      file_name: "foto-01.jpg",
      status: "review_required",
      error_message: null,
      ai_read_result: {
        reader_source: "ollama",
        model: "qwen2.5vl:3b",
        student_name: "Ana Silva",
        name_status: "readable",
        answers: [
          { question_number: 1, answer: "B", status: "answered", note: "" },
          { question_number: 2, answer: null, status: "uncertain", note: "Bolha apagada" },
        ],
        status: "review_required",
        preliminary_score: null,
        correct_count: null,
        score_note: "Nota não calculada: existe leitura incerta.",
      },
    }], "Turma 202 · Avaliação teste");

    expect(pdf.getNumberOfPages()).toBe(1);
    expect(pdf.output("arraybuffer")).toBeInstanceOf(ArrayBuffer);
    expect((pdf.output("arraybuffer") as ArrayBuffer).byteLength).toBeGreaterThan(500);
  });
});
