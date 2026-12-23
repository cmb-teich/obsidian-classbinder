import { GradingError } from "../errors.js";
import { Fraction } from "../math/fraction.js";
import { HUNDRED } from "../math/statistics.js";
import { messages } from "../messages.js";
import type { Entry, GradedEntry } from "../schemas/entries.js";
import type { GradeKey } from "../schemas/grade-key.js";
import { gradeForPercent, isValidGradeKey } from "./grade-key.js";
import { GRADE_SCALE, isWithin, POINT_SCALE, pointsOfGrade, scaleOf } from "./grade-scale.js";

export interface GradeKeys {
  /** Key of the profile. */
  primary: GradeKey;
  /** Keys for entries that name their own one (taken over from another course). */
  additional: readonly GradeKey[];
}

function keyForEntry(entry: Entry, { primary, additional }: GradeKeys): GradeKey {
  if (entry.gradeKeyId === undefined || entry.gradeKeyId === primary.id) return primary;
  const own = additional.find((key) => key.id === entry.gradeKeyId);
  if (!own || !isValidGradeKey(own)) {
    throw new GradingError("E05", messages.errors.entryGradeKey(entry.id, entry.gradeKeyId), "entries");
  }
  // Points and grades never mix in one average.
  if (own.type !== primary.type) throw new GradingError("E05", messages.errors.otherGradeSystem(entry.id, own.id), "entries");
  return own;
}

const percentOf = (entry: Extract<GradedEntry, { scale: "points" | "percent" }>): Fraction =>
  entry.scale === "points"
    ? Fraction.fromNumber(entry.value).dividedBy(Fraction.fromNumber(entry.max)).times(HUNDRED)
    : Fraction.fromNumber(entry.value);

/** every entry becomes a grade. */
export function gradeOfEntry(entry: GradedEntry, keys: GradeKeys, allowsDecimalGrades: boolean): Fraction {
  const key = keyForEntry(entry, keys);
  if (entry.scale === "points" || entry.scale === "percent") return Fraction.of(gradeForPercent(percentOf(entry), key));
  if (entry.scale === "mark") {
    // Notenpunkte only where the course counts in points.
    if (scaleOf(key).unit !== "points") throw new GradingError("E05", messages.errors.markInGradeCourse(entry.id), "entries");
    if (!isWithin(POINT_SCALE, entry.value)) throw new GradingError("E00", messages.errors.gradeOutOfRange(entry.id, messages.scales.points), "entries");
    if (!allowsDecimalGrades && !Number.isInteger(entry.value)) throw new GradingError("E00", messages.errors.decimalGradeNotAllowed(entry.id), "entries");
    return Fraction.fromNumber(entry.value);
  }
  // A graded entry is always a grade 1 to 6, also in Q1/Q2, where it becomes points.
  if (!isWithin(GRADE_SCALE, entry.value)) {
    throw new GradingError("E00", messages.errors.gradeOutOfRange(entry.id, messages.scales.grade), "entries");
  }
  if (!allowsDecimalGrades && !Number.isInteger(entry.value)) {
    throw new GradingError("E00", messages.errors.decimalGradeNotAllowed(entry.id), "entries");
  }
  const grade = Fraction.fromNumber(entry.value);
  return scaleOf(key).unit === "points" ? pointsOfGrade(grade) : grade;
}
