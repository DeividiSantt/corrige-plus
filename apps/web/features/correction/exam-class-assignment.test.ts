import { describe, expect, it } from "vitest";
import { validateExamClassAssignment } from "./exam-class-assignment";

describe("validateExamClassAssignment", () => {
  it("aceita a turma vinculada diretamente em avaliações legadas", () => {
    expect(validateExamClassAssignment({
      examClassId: "class-202",
      batchClassId: "class-202",
      hasExplicitAssignment: false,
      lookupFailed: false,
    })).toBe("allowed");
  });

  it("aceita outra turma apenas quando há vínculo explícito multiturma", () => {
    expect(validateExamClassAssignment({
      examClassId: "class-201",
      batchClassId: "class-202",
      hasExplicitAssignment: true,
      lookupFailed: false,
    })).toBe("allowed");
    expect(validateExamClassAssignment({
      examClassId: "class-201",
      batchClassId: "class-202",
      hasExplicitAssignment: false,
      lookupFailed: false,
    })).toBe("not_assigned");
  });

  it("não confunde falha na tabela de associações com turma incompatível", () => {
    expect(validateExamClassAssignment({
      examClassId: "class-201",
      batchClassId: "class-202",
      hasExplicitAssignment: false,
      lookupFailed: true,
    })).toBe("database_error");
  });
});
