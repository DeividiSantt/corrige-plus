import { describe, expect, it } from "vitest";
import { MAX_SKILL_NAME, parseSkillsCsv, skillNameFrom } from "./bncc-csv";

describe("parseSkillsCsv", () => {
  it("lê CSV com cabeçalho e ponto e vírgula", () => {
    const { skills, errors } = parseSkillsCsv("codigo;descricao\nEF05MA01;Ler e escrever números naturais\n");
    expect(errors).toEqual([]);
    expect(skills).toEqual([
      { code: "EF05MA01", name: "EF05MA01 – Ler e escrever números naturais", description: "Ler e escrever números naturais" },
    ]);
  });

  it("aceita vírgula, aspas e código entre parênteses", () => {
    const { skills } = parseSkillsCsv('Código,Descrição\n"(EF67LP28)","Ler, de forma autônoma, textos"');
    expect(skills[0].code).toBe("EF67LP28");
    expect(skills[0].description).toBe("Ler, de forma autônoma, textos");
  });

  it("aceita arquivo sem cabeçalho e ignora duplicados", () => {
    const { skills } = parseSkillsCsv("EM13MAT101;Interpretar gráficos\nEM13MAT101;Repetida");
    expect(skills).toHaveLength(1);
  });

  it("aponta linhas com código inválido", () => {
    const { skills, errors } = parseSkillsCsv("codigo;descricao\nXYZ;Algo\nEF01LP01;");
    expect(skills).toEqual([]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("Linha 2");
  });

  it("limita o nome ao tamanho aceito pelo banco", () => {
    expect(skillNameFrom("EF05MA01", "a".repeat(400)).length).toBe(MAX_SKILL_NAME);
  });
});
