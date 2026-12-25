/**
 * How many assessments a subject plans in the term: the numbers the teacher sets per category, shown only ("1 von 2");
 * the calculation never uses them. There are no suggestions: every subject is taught differently often.
 */
import type { Profile } from "../../src/core/index.js";

export interface Range {
  min: number;
  max: number;
}

const r = (min: number, max = min): Range => ({ min, max });

const own = (c: Profile["categories"][number]): Range | null =>
  c.plannedCount === undefined ? null : r(c.plannedCount, Math.max(c.plannedCount, c.plannedMax ?? c.plannedCount));

/** Planned range per category of the subject; none where nothing is set, for lesson grades and for inactive categories. */
export function plannedOf(profile: Profile, lessonCategoryId: string): Record<string, Range | null> {
  return Object.fromEntries(profile.categories.map((c) => [c.id, c.id === lessonCategoryId || !c.isActive ? null : own(c)]));
}

/** "2" or "2–3"; empty is null (no plan). */
export function parseRange(raw: string): Range | null | "invalid" {
  const value = raw.trim();
  if (value === "") return null;
  const match = /^(\d+)\s*(?:[-–]\s*(\d+))?$/.exec(value);
  if (!match) return "invalid";
  const min = Number(match[1]);
  const max = match[2] === undefined ? min : Number(match[2]);
  return min >= 1 && max >= min ? r(min, max) : "invalid";
}

export const formatRange = ({ min, max }: Range): string => (min === max ? String(min) : `${min}–${max}`);
