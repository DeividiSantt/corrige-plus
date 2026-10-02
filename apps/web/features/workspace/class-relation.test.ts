import { describe, expect, it } from "vitest";
import { classNameFromRelation } from "./class-relation";

describe("classNameFromRelation", () => {
  it("reads a class name from an object relation", () => {
    expect(classNameFromRelation({ name: "2ª SÉRIE 202" })).toBe("2ª SÉRIE 202");
  });

  it("reads a class name from an array relation", () => {
    expect(classNameFromRelation([{ name: "2ª SÉRIE 202" }])).toBe("2ª SÉRIE 202");
  });

  it("uses an explicit fallback when the relation has no class name", () => {
    expect(classNameFromRelation(null)).toBe("Turma não informada");
  });
});
