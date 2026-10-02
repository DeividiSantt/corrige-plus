export type ExamClassAssignmentResult = "allowed" | "not_assigned" | "database_error";

export function validateExamClassAssignment({
  examClassId,
  batchClassId,
  hasExplicitAssignment,
  lookupFailed,
}: {
  examClassId: string | null;
  batchClassId: string;
  hasExplicitAssignment: boolean;
  lookupFailed: boolean;
}): ExamClassAssignmentResult {
  if (examClassId === batchClassId) return "allowed";
  if (lookupFailed) return "database_error";
  return hasExplicitAssignment ? "allowed" : "not_assigned";
}
