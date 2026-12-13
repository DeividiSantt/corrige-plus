import { describe, expect, it } from "vitest";
import { containsKnownStudentIdentifier, containsLikelyPersonalData, interventionGenerationRequestSchema } from "./intervention-schema";

describe("intervention generation input", () => {
  it("accepts readable consecutive pages within the text limit", () => {
    const result = interventionGenerationRequestSchema.safeParse({
      classId: "00000000-0000-4000-8000-000000000001",
      confirmedNoIdentifiers: true,
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
      pages: [{ page: 1, text: "Resumo pedagógico da turma. ".repeat(12) }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing confirmation, repeated pages, and overlong text", () => {
    const base = {
      classId: "00000000-0000-4000-8000-000000000001",
      confirmedNoIdentifiers: true,
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
      pages: [{ page: 1, text: "Resumo pedagógico. ".repeat(20) }],
    };
    expect(interventionGenerationRequestSchema.safeParse({ ...base, confirmedNoIdentifiers: false }).success).toBe(false);
    expect(interventionGenerationRequestSchema.safeParse({ ...base, pages: [...base.pages, ...base.pages] }).success).toBe(false);
    expect(interventionGenerationRequestSchema.safeParse({ ...base, pages: [{ page: 1, text: "x".repeat(30_001) }] }).success).toBe(false);
  });

  it("flags known student names and common personal-data patterns", () => {
    expect(containsKnownStudentIdentifier("Relatório de João da Silva", ["João da Silva"])).toBe(true);
    expect(containsLikelyPersonalData("contato: ana@example.org")).toBe(true);
    expect(containsLikelyPersonalData("CPF 123.456.789-01")).toBe(true);
    expect(containsLikelyPersonalData("A turma avançou em leitura.")).toBe(false);
  });
});
