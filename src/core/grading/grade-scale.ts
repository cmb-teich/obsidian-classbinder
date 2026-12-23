import { Fraction } from "../math/fraction.js";
import { BEST_GRADE, HIGHEST_MARK, LOWEST_MARK, WORST_GRADE } from "../schemas/common.js";
import type { GradeKey } from "../schemas/grade-key.js";

/**
 * A grade system: grades 1 (best) to 6, or points 15 (best) to 0 in Q1/Q2 (Anlage D).
 * Everything is calculated the same way; only the bounds and the direction of "better" differ.
 */
export interface GradeScale {
  unit: "grade" | "points";
  best: number;
  worst: number;
}

export const GRADE_SCALE: GradeScale = { unit: "grade", best: BEST_GRADE, worst: WORST_GRADE };
export const POINT_SCALE: GradeScale = { unit: "points", best: HIGHEST_MARK, worst: LOWEST_MARK };

export const scaleOf = (key: GradeKey): GradeScale => (key.type === "pointSteps" ? POINT_SCALE : GRADE_SCALE);

const low = (scale: GradeScale) => Math.min(scale.best, scale.worst);
const high = (scale: GradeScale) => Math.max(scale.best, scale.worst);

export const isWithin = (scale: GradeScale, value: number) => value >= low(scale) && value <= high(scale);
export const isWholeIn = (scale: GradeScale, value: number) => Number.isInteger(value) && isWithin(scale, value);
export const clampTo = (scale: GradeScale, value: number) => Math.min(high(scale), Math.max(low(scale), value));

/** True if a is better than b: a lower grade, or more points. */
export const isBetter = (scale: GradeScale, a: number, b: number) => (scale.best < scale.worst ? a < b : a > b);

/**
 * Points of a grade in Q1/Q2 (lessons are always graded 1 to 6): the grade without tendency
 * is its middle point, P = 17 − 3·N (1 → 14, 2 → 11, 3 → 8, 4 → 5, 5 → 2, 6 → 0), exact, within 0 to 15.
 */
const POINTS_PER_GRADE = 3;
const POINTS_AT_GRADE_ZERO = 17;
export function pointsOfGrade(grade: Fraction): Fraction {
  const points = Fraction.of(POINTS_AT_GRADE_ZERO).minus(grade.times(Fraction.of(POINTS_PER_GRADE)));
  if (points.compare(Fraction.of(POINT_SCALE.worst)) < 0) return Fraction.of(POINT_SCALE.worst);
  if (points.compare(Fraction.of(POINT_SCALE.best)) > 0) return Fraction.of(POINT_SCALE.best);
  return points;
}

/** Grades get better downwards, points upwards; turns a value so that "better" always means "lower". */
export const towardsBetterIsLower = (scale: GradeScale, value: Fraction): Fraction =>
  scale.best < scale.worst ? value : Fraction.of(0).minus(value);
