import { z } from "zod";

const optionalNote = z.string().trim().max(1000).optional().transform((value) => value || null);

export const learningObservationSchema = z.object({
  classId: z.string().uuid(),
  studentId: z.string().uuid(),
  occurredOn: z.iso.date(),
  activityTitle: z.string().trim().max(160).optional().transform((value) => value || null),
  skillName: z.string().trim().max(180).optional().transform((value) => value || null),
  completed: optionalNote,
  notCompleted: optionalNote,
  demonstrated: optionalNote,
  supportNeeded: optionalNote,
}).refine(
  (value) => value.completed || value.notCompleted || value.demonstrated || value.supportNeeded,
  { message: "Preencha ao menos um campo de observação.", path: ["completed"] },
);

export type LearningObservationInput = z.input<typeof learningObservationSchema>;
