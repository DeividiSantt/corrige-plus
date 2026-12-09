import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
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
    vi.stubEnv("ANSWER_READER", "openai");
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
    vi.stubEnv("ANSWER_READER", "openai");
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

  it("usa Ollama local por padrão com imagem e saída JSON estruturada", async () => {
    vi.stubEnv("ANSWER_READER", "ollama");
    vi.stubEnv("OLLAMA_MODEL", "qwen2.5vl:3b");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      message: { content: JSON.stringify({
        student_name: null,
        name_status: "unreadable",
        answers,
      }) },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await readAnswerSheet({
      image: new Uint8Array([1, 2, 3]),
      mimeType: "image/jpeg",
      totalQuestions: 2,
      alternativesCount: 5,
      answerKey: [],
    });

    expect(result.reader_source).toBe("ollama");
    expect(result.model).toBe("qwen2.5vl:3b");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:11434/api/chat");
    expect(init.headers).toMatchObject({ "content-type": "application/json" });
    expect(JSON.stringify(JSON.parse(String(init.body)))).toContain('"images":["AQID"]');
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "qwen2.5vl:3b",
      stream: false,
      options: { temperature: 0, num_ctx: 8192 },
    });
    expect(result.status).toBe("review_required");
  });

  it("reduz imagens grandes somente para o Ollama e preserva os bytes originais", async () => {
    vi.stubEnv("ANSWER_READER", "ollama");
    const original = await sharp({
      create: { width: 3840, height: 2160, channels: 3, background: "white" },
    }).jpeg().toBuffer();
    const originalCopy = Buffer.from(original);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      message: { content: JSON.stringify({ student_name: null, name_status: "unreadable", answers }) },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await readAnswerSheet({
      image: new Uint8Array(original),
      mimeType: "image/jpeg",
      totalQuestions: 2,
      alternativesCount: 5,
      answerKey: [],
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const request = JSON.parse(String(init.body));
    const sentImage = Buffer.from(request.messages[0].images[0], "base64");
    const metadata = await sharp(sentImage).metadata();
    expect(metadata.width).toBe(1920);
    expect(metadata.height).toBe(1080);
    expect(metadata.format).toBe("jpeg");
    expect(original.equals(originalCopy)).toBe(true);
    expect(sentImage.byteLength).toBeLessThan(original.byteLength);
  });

  it("retorna erro claro quando o modelo configurado ainda não foi baixado", async () => {
    vi.stubEnv("ANSWER_READER", "ollama");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "model not found" }), { status: 404 })));

    await expect(readAnswerSheet({
      image: new Uint8Array([1]),
      mimeType: "image/png",
      totalQuestions: 1,
      alternativesCount: 5,
      answerKey: [],
    })).rejects.toMatchObject({ code: "OLLAMA_MODEL_NOT_FOUND", httpStatus: 503 });
  });

  it("não envia fotos a um servidor Ollama externo", async () => {
    vi.stubEnv("ANSWER_READER", "ollama");
    vi.stubEnv("OLLAMA_BASE_URL", "https://ollama.example.com");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(readAnswerSheet({
      image: new Uint8Array([1]),
      mimeType: "image/png",
      totalQuestions: 1,
      alternativesCount: 5,
      answerKey: [],
    })).rejects.toMatchObject({ code: "OLLAMA_URL_INVALID" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explica quando a imagem ainda excede o contexto do modelo", async () => {
    vi.stubEnv("ANSWER_READER", "ollama");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: JSON.stringify({ error: { type: "exceed_context_size_error", message: "request exceeds the available context size" } }),
    }), { status: 400 })));

    await expect(readAnswerSheet({
      image: new Uint8Array([1]),
      mimeType: "image/png",
      totalQuestions: 1,
      alternativesCount: 5,
      answerKey: [],
    })).rejects.toMatchObject({ code: "OLLAMA_CONTEXT_EXCEEDED", httpStatus: 413 });
  });
});
