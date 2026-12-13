import { z } from "zod";

export const interventionPlanSchema = z.object({
  summary: z.string().trim().min(20).max(1600),
  priorities: z.array(z.object({
    title: z.string().trim().min(3).max(160),
    rationale: z.string().trim().min(10).max(900),
    evidence: z.array(z.object({
      source_type: z.enum(["report_pdf", "confirmed_assessments"]),
      source_ref: z.string().trim().min(1).max(80),
      page: z.number().int().positive().nullable(),
      detail: z.string().trim().min(5).max(500),
    }).strict()).min(1).max(6),
  }).strict()).min(1).max(5),
  objectives: z.array(z.string().trim().min(8).max(320)).min(1).max(6),
  actions: z.array(z.object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(900),
    support: z.string().trim().min(5).max(500),
  }).strict()).min(1).max(8),
  follow_up: z.object({
    indicator: z.string().trim().min(8).max(500),
    suggested_period: z.string().trim().min(2).max(100),
  }).strict(),
}).strict();

export type InterventionPlan = z.infer<typeof interventionPlanSchema>;

export const interventionGenerationRequestSchema = z.object({
  classId: z.string().uuid(),
  confirmedNoIdentifiers: z.literal(true),
  idempotencyKey: z.string().uuid(),
  pages: z.array(z.object({
    page: z.number().int().positive(),
    text: z.string().max(8000),
  }).strict()).min(1).max(20),
}).strict().superRefine((value, context) => {
  const pageNumbers = value.pages.map((page) => page.page);
  if (new Set(pageNumbers).size !== pageNumbers.length) {
    context.addIssue({ code: "custom", message: "O PDF contém números de página repetidos." });
  }
  if (pageNumbers.some((page, index) => page !== index + 1)) {
    context.addIssue({ code: "custom", message: "Não foi possível validar a ordem das páginas do PDF." });
  }
  const nonEmpty = value.pages.filter((page) => page.text.trim().length > 0);
  const totalCharacters = value.pages.reduce((sum, page) => sum + page.text.trim().length, 0);
  const readablePages = nonEmpty.filter((page) => page.text.trim().length >= 20).length;
  if (totalCharacters < 300 || (nonEmpty.length > 0 && readablePages < Math.ceil(nonEmpty.length / 2))) {
    context.addIssue({ code: "custom", message: "O PDF tem pouco texto legível. Envie um arquivo com texto selecionável ou revise a extração." });
  }
  if (totalCharacters > 30_000) {
    context.addIssue({ code: "custom", message: "O texto extraído excede o limite permitido." });
  }
});

export function interventionPlanJsonSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["summary", "priorities", "objectives", "actions", "follow_up"],
    properties: {
      summary: { type: "string" },
      priorities: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "rationale", "evidence"],
          properties: {
            title: { type: "string" },
            rationale: { type: "string" },
            evidence: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["source_type", "source_ref", "page", "detail"],
                properties: {
                  source_type: { type: "string", enum: ["report_pdf", "confirmed_assessments"] },
                  source_ref: { type: "string" },
                  page: { type: ["integer", "null"] },
                  detail: { type: "string" },
                },
              },
            },
          },
        },
      },
      objectives: { type: "array", items: { type: "string" } },
      actions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "description", "support"],
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            support: { type: "string" },
          },
        },
      },
      follow_up: {
        type: "object",
        additionalProperties: false,
        required: ["indicator", "suggested_period"],
        properties: {
          indicator: { type: "string" },
          suggested_period: { type: "string" },
        },
      },
    },
  } as const;
}

export function containsKnownStudentIdentifier(text: string, identifiers: string[]) {
  const normalizedText = normalize(text);
  return identifiers.some((identifier) => {
    const normalizedIdentifier = normalize(identifier);
    return normalizedIdentifier.length >= 6 && normalizedText.includes(normalizedIdentifier);
  });
}

export function containsLikelyPersonalData(text: string) {
  return /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(text)
    || /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(text)
    || /(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-. ]?\d{4}\b/.test(text);
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
