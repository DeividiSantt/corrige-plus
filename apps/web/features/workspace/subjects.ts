export const DEFAULT_SUBJECTS = [
  "Arte",
  "Biologia",
  "Ciências",
  "Educação Física",
  "Ensino Religioso",
  "Filosofia",
  "Física",
  "Geografia",
  "História",
  "Língua Espanhola",
  "Língua Inglesa",
  "Língua Portuguesa",
  "Literatura",
  "Matemática",
  "Química",
  "Redação",
  "Sociologia",
  "Tecnologia e Inovação",
  "Projeto de Vida",
] as const;

export function normalizeSubjectName(name: string) {
  return name.trim().toLocaleLowerCase("pt-BR");
}

export function subjectComparisonKey(name: string) {
  return normalizeSubjectName(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function mergeSubjectOptions(...groups: (string | null | undefined)[][]) {
  const byName = new Map<string, string>();
  for (const name of groups.flat()) {
    const trimmed = name?.trim().replace(/\s+/g, " ");
    if (!trimmed || subjectComparisonKey(trimmed) === "multidisciplinar") continue;
    const normalized = subjectComparisonKey(trimmed);
    if (!byName.has(normalized)) byName.set(normalized, trimmed);
  }
  return [...byName.values()].sort((left, right) => left.localeCompare(right, "pt-BR"));
}
