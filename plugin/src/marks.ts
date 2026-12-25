/**
 * The marks a course gives: grades 1 to 6, or points 15 to 0 in Q1/Q2 (Anlage D).
 * Lesson grades stay 1 to 6 everywhere; set values, final grades and charts follow the course.
 */
import {
  formatNumber,
  Fraction,
  GRADE_SCALE,
  gradeForPercent,
  isWholeIn,
  isWithin,
  messages,
  POINT_SCALE,
  pointsOfGrade,
  resolveProfile,
  scaleOf,
  type Entry,
  type GradeKey,
  type GradeScale,
  shownDecimal,
} from "../../src/core/index.js";
import type { CourseData, StoreData } from "./store.js";

const TENTHS = 10;
const HUNDRED = Fraction.of(100);
const text = messages.plugin;

/** Best first: 1 … 6 or 15 … 0. */
export const marksOf = (scale: GradeScale): number[] => {
  const step = Math.sign(scale.worst - scale.best);
  return Array.from({ length: Math.abs(scale.worst - scale.best) + 1 }, (_, i) => scale.best + i * step);
};

/** Position counted from the best mark (0 = best). */
export const markIndex = (scale: GradeScale, mark: number) => Math.abs(mark - scale.best);

export const isWholeMark = (scale: GradeScale, value: number) => isWholeIn(scale, value);

/** A set category value may have one decimal, e.g. 2.3 or 12.5. */
export const isCategoryMark = (scale: GradeScale, value: number) =>
  isWithin(scale, value) && Number.isInteger(Number((value * TENTHS).toFixed(6)));

/** Grade system of the course (the key of its profile); grades if the key is missing. */
export function courseScale(store: StoreData, data: CourseData): GradeScale {
  const { profile } = resolveProfile(store.settings, data.course, "", store.gradeKeys);
  const key = store.gradeKeys.find((k) => k.id === profile.gradeKeyId);
  return key ? scaleOf(key) : GRADE_SCALE;
}

/** How an assessment can be entered: points with a maximum, percent, a grade 1 to 6, and in Q1/Q2 also Notenpunkte 0 to 15. */
export const inputScalesOf = (scale: GradeScale): Entry["scale"][] =>
  scale.unit === "points" ? ["points", "percent", "mark", "grade"] : ["points", "percent", "grade"];

/**
 * A typed result, or null if it is empty or outside what the input allows.
 * Grades and Notenpunkte take one decimal (2,3; 10,5) where the profile allows decimals (tests and presentations are not whole grades).
 */
export function resultOf(raw: string, input: Entry["scale"], max: number | undefined, allowsDecimals: boolean): number | null {
  const value = Number(raw.trim().replace(",", "."));
  if (raw.trim() === "" || !Number.isFinite(value)) return null;
  if (input === "points") return max !== undefined && value >= 0 && value <= max ? value : null;
  if (input === "percent") return value >= 0 && value <= 100 ? value : null;
  const scale = input === "mark" ? POINT_SCALE : GRADE_SCALE;
  if (!isWithin(scale, value)) return null;
  return (allowsDecimals ? isCategoryMark(scale, value) : Number.isInteger(value)) ? value : null;
}

/** "Erlaubt: …" for an input that does not fit. */
export function rangeOf(input: Entry["scale"], max: number | undefined, allowsDecimals: boolean): string {
  if (input === "points") return max !== undefined && max > 0 ? text.allowedRange(text.ranges.points(formatNumber(max))) : text.maxPointsInvalid;
  if (input === "percent") return text.allowedRange(text.ranges.percent);
  return text.allowedRange(text.ranges[input](allowsDecimals));
}

/** What a valid result gives: "74 % → 10" with the key, "2,3 → 10,1 P." for a grade in Q1/Q2, "Note 2,3", "11 Punkte". */
export function previewOf(value: number, input: Entry["scale"], max: number | undefined, key: GradeKey | undefined): string {
  if (input === "mark") return text.previewMark(formatNumber(value));
  if (input === "grade") {
    if (key && scaleOf(key).unit === "points") return text.gradeAsPoints(formatNumber(value), formatNumber(Number(pointsOfGrade(Fraction.fromNumber(value)).toDecimal(1))));
    return text.previewGrade(formatNumber(value));
  }
  if (!key) return "";
  const percent = input === "points" ? Fraction.fromNumber(value).dividedBy(Fraction.fromNumber(max!)).times(HUNDRED) : Fraction.fromNumber(value);
  return text.preview(shownDecimal(percent.toDecimal(1)), gradeForPercent(percent, key));
}
