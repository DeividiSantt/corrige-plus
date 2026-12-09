import { describe, expect, it } from "vitest";
import { learningObservationSchema } from "./observation-schema";

const validInput = {
  classId: "41c6cbe0-2427-4bc1-a70e-c86f2a6372f3",
  studentId: "0d2765d9-5f84-4bc1-8c5b-c71f1c8ebda9",
  occurredOn: "2026-10-20",
  activityTitle: "  Leitura em dupla  ",
  skillName: "  Identificar ideia principal ",
  completed: "  Leu o primeiro parágrafo com autonomia. ",
};

describe("learningObservationSchema", () => {
  it("normalizes optional text and accepts an observation", () => {
    expect(learningObservationSchema.parse(validInput)).toMatchObject({
      activityTitle: "Leitura em dupla",
      skillName: "Identificar ideia principal",
      completed: "Leu o primeiro parágrafo com autonomia.",
      notCompleted: null,
    });
  });

  it("requires at least one pedagogical note", () => {
    const result = learningObservationSchema.safeParse({ ...validInput, completed: "  ", notCompleted: "", demonstrated: "", supportNeeded: "" });
    expect(result.success).toBe(false);
  });

  it("limits free text to 1000 characters", () => {
    const result = learningObservationSchema.safeParse({ ...validInput, completed: "x".repeat(1001) });
    expect(result.success).toBe(false);
  });
});
