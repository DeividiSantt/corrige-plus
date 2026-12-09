import { describe, expect, it } from "vitest";
import { evaluateDemoAnswers, demoQuestions } from "./learning-demo";

describe("recomendações da demonstração", () => {
  it("sugere estudo apenas para a habilidade errada", () => {
    const answers = Object.fromEntries(demoQuestions.map((question) => [question.id, question.correctOption]));
    answers["q-causa"] = "A";

    const result = evaluateDemoAnswers(answers);
    if (!result) throw new Error("A atividade completa não foi avaliada.");

    expect(result.correct).toBe(2);
    expect(result.total).toBe(3);
    expect(result.recommendations.map((item) => item.skillId)).toEqual(["causa-efeito"]);
  });

  it("oferece aprofundamento quando todas as respostas estão corretas", () => {
    const answers = Object.fromEntries(demoQuestions.map((question) => [question.id, question.correctOption]));

    const result = evaluateDemoAnswers(answers);
    if (!result) throw new Error("A atividade completa não foi avaliada.");

    expect(result.correct).toBe(3);
    expect(result.recommendations.map((item) => item.skillId)).toEqual(["aprofundamento"]);
  });

  it("não avalia uma atividade incompleta", () => {
    expect(evaluateDemoAnswers({ "q-ideia": "B" })).toBeNull();
  });
});
