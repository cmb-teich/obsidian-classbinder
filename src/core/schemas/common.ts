import { z } from "zod";
import { messages } from "../messages.js";

export const SCHEMA_VERSION = 3;

/** Reads an object without the named fields: the programme (Bildungsgang) of a 1.5 preview is dropped on reading and gone on the next write. */
export const withoutFields = (...names: string[]) => (raw: unknown): unknown => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !names.includes(key)));
};
export const BEST_GRADE = 1;
export const WORST_GRADE = 6;
/** Bounds over both systems (grades 1 to 6, points 15 to 0); the grade key of the course narrows them during calculation. */
export const LOWEST_MARK = 0;
export const HIGHEST_MARK = 15;
/** Level of a manual grade that replaces the overall result instead of one category. */
export const OVERALL_LEVEL = "overall";

/** no real names in the core. */
export const STUDENT_ID_PATTERN = /^[A-Z]{1,2}[0-9]{2,4}$/;

export const schemaVersion = z.literal(SCHEMA_VERSION);
export const id = z.string().min(1);
export const studentId = z.string().regex(STUDENT_ID_PATTERN, messages.validation.studentId);
export const wholeGrade = z.number().int().min(LOWEST_MARK).max(HIGHEST_MARK);
/** Grade with at most one decimal, e.g. 2.3 (only for setting the grade of a category). */
export const gradeWithOneDecimal = z
  .number()
  .min(LOWEST_MARK)
  .max(HIGHEST_MARK)
  .refine((g) => Number.isInteger(Number((g * 10).toFixed(6))), messages.validation.oneDecimal);
export const scale = z.enum(["grade", "percent", "points"]);

/** Reports every repeated ID at its own position, so that the message can name the entry. */
export const reportDuplicateIds = (message: string) => (items: { id: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) ctx.addIssue({ code: "custom", message, path: [index, "id"] });
    seen.add(item.id);
  });
};

export const hasUniqueIds = (items: { id: string }[]) => new Set(items.map((i) => i.id)).size === items.length;
export const hasUniqueKeys = <T>(items: T[], key: (item: T) => unknown[]) =>
  new Set(items.map((i) => JSON.stringify(key(i)))).size === items.length;
