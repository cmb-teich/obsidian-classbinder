import { GradingError } from "../errors.js";
import { messages } from "../messages.js";
import { OVERALL_LEVEL } from "../schemas/common.js";
import type { ManualGrade } from "../schemas/records.js";
import { assertMatchingGradeKey } from "./grade-key.js";
import { isWholeIn, isWithin, scaleOf, type GradeScale } from "./grade-scale.js";
import type { StudentInput } from "./types.js";

/** The schemas allow 0 to 15 for both systems; here the course's own system decides. */
function assertManualGradesIn(scale: GradeScale, manualGrades: readonly ManualGrade[]): void {
  const wrong = manualGrades.find((g) => (g.level === OVERALL_LEVEL ? !isWholeIn(scale, g.grade) : !isWithin(scale, g.grade)));
  if (wrong) {
    throw new GradingError("E00", messages.errors.manualOutOfRange(wrong.studentId, wrong.level, messages.scales[scale.unit]), "manualGrades");
  }
}

/** Rejects inconsistent input before anything is calculated. */
export function assertValidStudentInput(input: StudentInput): void {
  const { profile, gradeKey, entries, previousGrade, manualGrades = [] } = input;
  assertMatchingGradeKey(gradeKey, profile.gradeKeyId);
  const scale = scaleOf(gradeKey);
  if (previousGrade !== undefined && !isWholeIn(scale, previousGrade)) {
    throw new GradingError("E00", messages.errors.invalidPreviousGrade(messages.scales[scale.unit]), "previousGrades");
  }
  assertManualGradesIn(scale, manualGrades);
  if (new Set(entries.map((e) => `${e.studentId}|${e.courseId}`)).size > 1) {
    throw new GradingError("E00", messages.errors.mixedEntries(), "entries");
  }
  const known = new Set(profile.categories.map((c) => c.id));
  const entry = entries.find((e) => !known.has(e.categoryId));
  if (entry) throw new GradingError("E00", messages.errors.unknownEntryCategory(entry.id, entry.categoryId), "entries");
  const manual = manualGrades.find((g) => g.level !== OVERALL_LEVEL && !known.has(g.level));
  if (manual) throw new GradingError("E00", messages.errors.unknownManualCategory(manual.studentId, manual.level), "manualGrades");
}
