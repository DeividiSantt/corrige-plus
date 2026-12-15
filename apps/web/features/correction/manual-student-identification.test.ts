import { describe, expect, it } from "vitest";
import { sortCandidatesForIdentification, type ManualStudentCandidate } from "./manual-student-identification";

const candidate = (fullName: string, callNumber: string | null, hasExistingCorrection: boolean): ManualStudentCandidate => ({
  answerSheetId: fullName,
  fullName,
  registrationNumber: null,
  callNumber,
  hasExistingCorrection,
  canBeSelected: true,
});

const list = [
  candidate("Ana Júlia Souza", "1", true),
  candidate("Bruno Lima", "2", false),
  candidate("João Pedro", "12", false),
];

describe("sortCandidatesForIdentification", () => {
  it("separa quem ainda não tem cartão de quem já foi corrigido", () => {
    const { pending, corrected } = sortCandidatesForIdentification(list, "");
    expect(pending.map((item) => item.fullName)).toEqual(["Bruno Lima", "João Pedro"]);
    expect(corrected.map((item) => item.fullName)).toEqual(["Ana Júlia Souza"]);
  });

  it("busca por nome sem acento e por número de chamada exato", () => {
    expect(sortCandidatesForIdentification(list, "joao").pending.map((item) => item.fullName)).toEqual(["João Pedro"]);
    expect(sortCandidatesForIdentification(list, "julia").corrected.map((item) => item.fullName)).toEqual(["Ana Júlia Souza"]);
    expect(sortCandidatesForIdentification(list, "2").pending.map((item) => item.fullName)).toEqual(["Bruno Lima"]);
  });
});
