/**
 * Lê um CSV de habilidades (ex.: lista oficial da BNCC exportada pela escola)
 * com as colunas `codigo` e `descricao`. Aceita `;`, `,` ou tabulação,
 * aspas duplas e cabeçalho opcional. Não inventa códigos: só usa o que vier
 * no arquivo.
 */
export type ImportedSkill = { code: string; name: string; description: string };

export const MAX_SKILL_NAME = 180;
export const MAX_SKILL_DESCRIPTION = 2000;
export const MAX_IMPORT_ROWS = 3000;

function detectDelimiter(line: string) {
  const candidates = [";", "\t", ","] as const;
  return candidates.reduce((best, candidate) => (line.split(candidate).length > line.split(best).length ? candidate : best), ";");
}

function splitLine(line: string, delimiter: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

const CODE_PATTERN = /^[A-Z]{2}\d{2}[A-Z]{2,3}\d{2,3}[A-Z]?$/;

export function skillNameFrom(code: string, description: string) {
  const base = `${code} – ${description}`.replace(/\s+/g, " ").trim();
  return base.length <= MAX_SKILL_NAME ? base : `${base.slice(0, MAX_SKILL_NAME - 1).trimEnd()}…`;
}

export function parseSkillsCsv(text: string): { skills: ImportedSkill[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return { skills: [], errors: ["O arquivo está vazio."] };
  const delimiter = detectDelimiter(lines[0]);
  const header = splitLine(lines[0], delimiter).map((cell) => cell.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const codeIndex = header.findIndex((cell) => cell === "codigo" || cell === "code" || cell === "codigo bncc");
  const descriptionIndex = header.findIndex((cell) => cell === "descricao" || cell === "habilidade" || cell === "description");
  const hasHeader = codeIndex >= 0 && descriptionIndex >= 0;
  const codeColumn = hasHeader ? codeIndex : 0;
  const descriptionColumn = hasHeader ? descriptionIndex : 1;
  const body = hasHeader ? lines.slice(1) : lines;

  const errors: string[] = [];
  if (body.length > MAX_IMPORT_ROWS) {
    return { skills: [], errors: [`O arquivo tem ${body.length} linhas; o limite é ${MAX_IMPORT_ROWS}.`] };
  }

  const seen = new Set<string>();
  const skills: ImportedSkill[] = [];
  body.forEach((line, index) => {
    const lineNumber = index + (hasHeader ? 2 : 1);
    const cells = splitLine(line, delimiter);
    const code = (cells[codeColumn] ?? "").toUpperCase().replace(/[()\s]/g, "");
    const description = (cells[descriptionColumn] ?? "").replace(/\s+/g, " ").trim();
    if (!CODE_PATTERN.test(code)) {
      errors.push(`Linha ${lineNumber}: código "${code || "vazio"}" não segue o formato BNCC (ex.: EF05MA01).`);
      return;
    }
    if (description.length < 2) {
      errors.push(`Linha ${lineNumber}: descrição ausente.`);
      return;
    }
    if (seen.has(code)) return;
    seen.add(code);
    skills.push({ code, name: skillNameFrom(code, description), description: description.slice(0, MAX_SKILL_DESCRIPTION) });
  });

  return { skills, errors };
}
