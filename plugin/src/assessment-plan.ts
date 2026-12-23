/**
 * How many assessments a course plans in the term: a suggestion by hours in the term, as an assessment concept
 * of a school might set it, which the teacher can overwrite per category.
 * Shown only ("1 von 2"); the calculation never uses it.
 */
import type { Course, Profile } from "../../src/core/index.js";

export interface Range {
  min: number;
  max: number;
}

export interface PlanInput {
  track: Course["track"];
  term: string;
  hoursPerWeek: number | null;
  /** Subject with written work (Klassenarbeiten). */
  isWritten: boolean;
}

export interface Plan {
  written: Range | null;
  /** Eigenständige Noten der sonstigen Leistung; the plugin spreads them over the part assessments. */
  other: Range | null;
}

/** The tables have columns for 20, 40, 60 and 80 hours in the term; one lesson a week is about 20 hours. */
const HOURS_PER_COLUMN = 20;
const WEEKS_PER_TERM = 20;
type Row = readonly [Range, Range, Range, Range];
const r = (min: number, max = min): Range => ({ min, max });

interface TrackTable {
  written: Row;
  otherWritten: Row;
  otherNotWritten: Row;
}

/** Example numbers per track (Anlage A, A-AV, B). */
const TABLES: Partial<Record<Course["track"], TrackTable>> = {
  A: {
    written: [r(1), r(1), r(2), r(3)],
    otherWritten: [r(1), r(1), r(2), r(3)],
    otherNotWritten: [r(1), r(2), r(3), r(4)],
  },
  "A-AV": {
    written: [r(1), r(2), r(2), r(2, 3)],
    otherWritten: [r(1), r(1), r(2), r(2, 3)],
    otherNotWritten: [r(1), r(2), r(3), r(3)],
  },
  B: {
    written: [r(1), r(2), r(2), r(3)],
    otherWritten: [r(2), r(2), r(2), r(3)],
    otherNotWritten: [r(2), r(2), r(3), r(4)],
  },
};

/** Anlage D (3.5.3): Klausuren by phase and term; EF 1st term "1–2". Q2 2nd term (Abitur, 1) is not told apart from Q1. */
const KLAUSUREN: Partial<Record<Course["track"], readonly [Range, Range]>> = {
  "D-EF": [r(1, 2), r(2)],
  "D-Q": [r(2), r(2)],
};

const termHalf = (term: string): 0 | 1 => (term.endsWith("-2") ? 1 : 0);

function column(hoursPerWeek: number): number {
  const hoursInTerm = hoursPerWeek * WEEKS_PER_TERM;
  return Math.min(3, Math.max(0, Math.ceil(hoursInTerm / HOURS_PER_COLUMN) - 1));
}

export function suggestedPlan({ track, term, hoursPerWeek, isWritten }: PlanInput): Plan {
  const klausuren = KLAUSUREN[track];
  if (klausuren) return { written: isWritten ? klausuren[termHalf(term)] : null, other: null };
  if (hoursPerWeek === null) return { written: null, other: null };
  if (track === "C") {
    // At least as many per school year as weekly hours, at least one per term (3.4.2); the concept names no number for the others.
    const written = isWritten ? r(Math.max(1, Math.ceil(hoursPerWeek / 2))) : null;
    return { written, other: written ? partsFor(written) : null };
  }
  const table = TABLES[track];
  if (!table) return { written: null, other: null };
  const i = column(hoursPerWeek);
  return isWritten ? { written: table.written[i]!, other: table.otherWritten[i]! } : { written: null, other: table.otherNotWritten[i]! };
}

/** Spreads a number over categories, the first ones getting one more; a category left with nothing gets no plan. */
export function distribute(total: Range, ids: readonly string[]): Record<string, Range | null> {
  const share = (n: number, i: number) => Math.floor(n / ids.length) + (i < n % ids.length ? 1 : 0);
  return Object.fromEntries(
    ids.map((id, i) => {
      const min = share(total.min, i);
      const max = share(total.max, i);
      return [id, max === 0 ? null : r(Math.max(1, min), max)];
    }),
  );
}

const WRITTEN = "written";

/** "1 SL, 2 TL" per double lesson, so two part assessments per written one where the concept is silent (Anlage C). */
const PARTS_PER_WRITTEN = 2;
const partsFor = (written: Range): Range => r(written.min * PARTS_PER_WRITTEN, written.max * PARTS_PER_WRITTEN);
const own = (c: Profile["categories"][number]): Range | null =>
  c.plannedCount === undefined ? null : r(c.plannedCount, Math.max(c.plannedCount, c.plannedMax ?? c.plannedCount));

/** Planned range per category of the course: own numbers win, otherwise the suggestion; lesson grades have none. */
export function plannedOf(profile: Profile, course: Pick<Course, "track" | "term">, lessonCategoryId: string): Record<string, Range | null> {
  const written = profile.categories.find((c) => c.id === WRITTEN);
  const plan = suggestedPlan({ track: course.track, term: course.term, hoursPerWeek: profile.hoursPerWeek ?? null, isWritten: written?.isActive ?? false });
  const others = profile.categories.filter((c) => c.id !== WRITTEN && c.id !== lessonCategoryId && c.isActive).map((c) => c.id);
  const writtenPlan = written?.isActive ? (own(written) ?? plan.written) : null;
  const other = course.track === "C" ? (writtenPlan ? partsFor(writtenPlan) : null) : plan.other;
  const spread = other ? distribute(other, others) : {};
  return Object.fromEntries(
    profile.categories.map((c) => {
      if (c.id === lessonCategoryId || !c.isActive) return [c.id, null];
      return [c.id, own(c) ?? (c.id === WRITTEN ? plan.written : (spread[c.id] ?? null))];
    }),
  );
}

/** "2" or "2–3"; empty is null (follow the suggestion). */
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
