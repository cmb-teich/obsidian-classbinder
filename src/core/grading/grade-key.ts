import { GradingError } from "../errors.js";
import { Fraction } from "../math/fraction.js";
import { messages } from "../messages.js";
import { DEFAULT_GRADE_LABELS, type GradeLabels } from "../schemas/grade-labels.js";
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

const SCHWACH_POINTS = 4;
const WEAK_PREFIX = "schwach ";

/** Points 15 to 13 are the grade 1 plus, flat, minus; 12 to 10 the 2 and so on; 0 is the 6. */
const pointGrade = (points: number): { grade: number; tendency: "" | " plus" | " minus" } => {
  if (points === 0) return { grade: 6, tendency: "" };
  return { grade: 5 - Math.floor((points - 1) / 3), tendency: (["", " plus", " minus"] as const)[points % 3 === 2 ? 0 : points % 3 === 0 ? 1 : 2] };
};

/** The name of a grade; the labels of 1 to 6 are set once, points get them with plus and minus. */
export const labelOf = (grade: number | null, key: GradeKey, labels: GradeLabels = DEFAULT_GRADE_LABELS): string | null => {
  if (grade === null) return null;
  if (key.type === "percentSteps") return labels[grade as keyof GradeLabels] ?? null;
  // 4 points are a step of their own: "schwach ausreichend" (APO-BK Anlage D § 11, APO-GOSt § 16 Absatz 2), here "schwach " and the name of the 4.
  if (grade === SCHWACH_POINTS) return `${WEAK_PREFIX}${labels[4]}`;
  const { grade: note, tendency } = pointGrade(grade);
  return `${labels[note as keyof GradeLabels]}${tendency}`;
};

export const isValidGradeKey = (key: GradeKey): boolean => gradeKeySchema.safeParse(key).success;

export function assertMatchingGradeKey(key: GradeKey, expectedId: string): void {
  if (!isValidGradeKey(key)) throw new GradingError("E05", messages.errors.invalidGradeKey(), "gradeKeys");
  if (key.id !== expectedId) throw new GradingError("E05", messages.errors.wrongGradeKey(expectedId, key.id), "gradeKeys");
}
