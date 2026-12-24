import { z } from "zod";
import { messages } from "../messages.js";
import { BEST_GRADE, HIGHEST_MARK, id, LOWEST_MARK, reportDuplicateIds, schemaVersion, studentId, WORST_GRADE } from "./common.js";

const commonFields = {
  id,
  studentId,
  courseId: id,
  categoryId: id,
  kind: z.string().optional(),
  // The addition typed by a person, only written when it reads like a word the plugin puts into `kind` itself.
  addition: z.string().optional(),
  weight: z.number().positive().optional(),
  status: z.enum(["graded", "notGraded", "excused", "pending"]).optional(),
  date: z.iso.date().optional(),
  lessonId: z.string().optional(),
  gradeKeyId: id.optional(),
  origin: z.strictObject({ courseId: id, note: z.string().optional() }).optional(),
  // Without it the term of the file applies.
  term: id.optional(),
};

/** Only a graded entry needs a value; "not graded", "excused" or "pending" may stand without one (decision 32). */
const hasValueIfGraded = (e: { status?: string | undefined; value?: number | undefined }) =>
  e.value !== undefined || (e.status !== undefined && e.status !== "graded");
const valueRequired = { message: messages.validation.missingValue, path: ["value"] };

export const entrySchema = z.discriminatedUnion("scale", [
  // Always a grade 1 to 6 (in Q1/Q2 it becomes points); decimals are checked during calculation.
  z
    .strictObject({ ...commonFields, scale: z.literal("grade"), value: z.number().min(BEST_GRADE).max(WORST_GRADE).optional() })
    .refine(hasValueIfGraded, valueRequired),
  // Notenpunkte 0 to 15, only in a course with points (Q1/Q2); decimals as for grades.
  z
    .strictObject({ ...commonFields, scale: z.literal("mark"), value: z.number().min(LOWEST_MARK).max(HIGHEST_MARK).optional() })
    .refine(hasValueIfGraded, valueRequired),
  z
    .strictObject({ ...commonFields, scale: z.literal("percent"), value: z.number().min(0).max(100).optional() })
    .refine(hasValueIfGraded, valueRequired),
  z
    .strictObject({ ...commonFields, scale: z.literal("points"), value: z.number().min(0).optional(), max: z.number().positive() })
    .refine(hasValueIfGraded, valueRequired)
    .refine((e) => e.value === undefined || e.value <= e.max, { error: messages.validation.pointsAboveMaximum, path: ["value"] }),
]);

export const entriesSchema = z.strictObject({
  schema: schemaVersion,
  term: id,
  entries: z.array(entrySchema).superRefine(reportDuplicateIds(messages.validation.duplicateEntry)),
});

export type Entry = z.infer<typeof entrySchema>;
/** An entry that counts: graded and with a value. */
export type GradedEntry = Entry & { value: number };
export type EntryStatus = NonNullable<Entry["status"]>;
export type Entries = z.infer<typeof entriesSchema>;
