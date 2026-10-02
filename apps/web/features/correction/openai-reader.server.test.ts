import { afterEach, describe, expect, it, vi } from "vitest";
import { calculatePreliminaryScore, readAnswerSheet, type OpenAIAnswer } from "./openai-reader.server";

const answers: OpenAIAnswer[] = [
  { question_number: 1, answer: "A", status: "answered", note: "" },
  { question_number: 2, answer: null, status: "blank", note: "Nenhuma bolha marcada." },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("OpenAI answer-sheet reader", () => {
  it("envia a imagem original à Responses API e valida a leitura estruturada", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-secret");
    vi.stubEnv("OPENAI_MODEL", "gpt-6-luna");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      output: [{ content: [{ type: "output_text", text: JSON.stringify({
        student_name: "Ana Silva",
        name_status: "readable",
        answers,
      }) }] }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await readAnswerSheet({
      image: new Uint8Array([1, 2, 3]),
      mimeType: "image/jpeg",
      totalQuestions: 2,
      alternativesCount: 5,
      answerKey: [
        { question_number: 1, correct_answer: "A", score_value: 2, is_cancelled: false },
        { question_number: 2, correct_answer: "B", score_value: 3, is_cancelled: false },
      ],
    });

    expect(result.student_name).toBe("Ana Silva");
    expect(result.preliminary_score).toBe(2);
    expect(result.status).toBe("completed");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(init.headers).toMatchObject({ authorization: "Bearer test-secret" });
    expect(JSON.parse(String(init.body))).toMatchObject({ store: false, model: "gpt-6-luna" });
    expect(JSON.stringify(JSON.parse(String(init.body)))).toContain("data:image/jpeg;base64,AQID");
  });

  it("não calcula nota quando há marcação incerta ou questões ausentes", () => {
    const key = [
      { question_number: 1, correct_answer: "A", score_value: 2, is_cancelled: false },
      { question_number: 2, correct_answer: "B", score_value: 3, is_cancelled: false },
    ];
    expect(calculatePreliminaryScore([
      answers[0], { ...answers[1], status: "uncertain" },
    ], key, 2)).toEqual({ score: null, correctCount: null });
    expect(calculatePreliminaryScore([answers[0]], key, 2)).toEqual({ score: null, correctCount: null });
  });

  it("rejeita alternativas fora do conjunto configurado sem inventar resposta", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      output: [{ content: [{ type: "output_text", text: JSON.stringify({
        student_name: null,
        name_status: "unreadable",
        answers: [{ question_number: 1, answer: "E", status: "answered", note: "" }],
      }) }] }],
    }), { status: 200 })));

    await expect(readAnswerSheet({
      image: new Uint8Array([1]),
      mimeType: "image/png",
      totalQuestions: 1,
      alternativesCount: 4,
      answerKey: [],
    })).rejects.toMatchObject({ code: "OPENAI_INVALID_OUTPUT" });
  });
});
