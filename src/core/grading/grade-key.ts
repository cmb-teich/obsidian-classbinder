import { GradingError } from "../errors.js";
import { Fraction } from "../math/fraction.js";
import { messages } from "../messages.js";
import { gradeKeySchema, type GradeKey } from "../schemas/grade-key.js";

/** Highest step whose lower bound is reached; nothing is rounded beforehand. */
export function gradeForPercent(percent: Fraction, key: GradeKey): number {
  // Steps fall strictly and end at 0, so the first match is the best one.
  return key.steps.find((step) => Fraction.fromNumber(step.minPercent).compare(percent) <= 0)!.grade;
}

/** Keys that work on exact percent and give the grade only at the end (IHK). */
export const usesPercent = (key: GradeKey): boolean => key.type === "percentSteps" && key.calc === "percent";

/**
 * "Exactly x,5 counts to the better grade". Grades and points: on unless the key says otherwise (the way it always was);
 * percent: off unless the key says otherwise (the table of the IHK).
 */
export const halfToBetterOf = (key: GradeKey): boolean => key.halfToBetter ?? !usesPercent(key);

export const labelOf = (grade: number | null, key: GradeKey): string | null =>
  grade === null ? null : key.labels[String(grade)] ?? null;

export const isValidGradeKey = (key: GradeKey): boolean => gradeKeySchema.safeParse(key).success;

export function assertMatchingGradeKey(key: GradeKey, expectedId: string): void {
  if (!isValidGradeKey(key)) throw new GradingError("E05", messages.errors.invalidGradeKey(), "gradeKeys");
  if (key.id !== expectedId) throw new GradingError("E05", messages.errors.wrongGradeKey(expectedId, key.id), "gradeKeys");
}
