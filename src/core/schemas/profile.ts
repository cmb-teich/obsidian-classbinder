import { z } from "zod";
import { messages } from "../messages.js";
import { hasUniqueIds, id, OVERALL_LEVEL, scale, schemaVersion } from "./common.js";

/** More would be a whole timetable; guards against typing errors. */
export const MAX_HOURS_PER_WEEK = 40;

export const categorySchema = z.strictObject({
  id: id.refine((value) => value !== OVERALL_LEVEL, messages.validation.reservedCategory),
  name: z.string().min(1),
  weight: z.number().min(0),
  scale,
  aggregation: z.literal("mean"),
  isActive: z.boolean(),
  isRequired: z.boolean().optional(),
  /** How many assessments are planned in the term (e.g. 2 class tests); shown only, the calculation ignores it. */
  plannedCount: z.number().int().min(1).optional(),
  /** Upper end when the plan is a range such as "2–3"; shown only. */
  plannedMax: z.number().int().min(1).optional(),
});

export const previousTermSchema = z.strictObject({
  isActive: z.boolean(),
  mode: z.enum(["share", "weight"]),
  value: z.number().min(0),
  basis: z.enum(["final", "calculated"]),
  isLenient: z.boolean().default(false),
});

export const roundingSchema = z.strictObject({
  gradeFromAverage: z.enum(["truncateDecimal", "halfToBetter", "commercial", "alwaysBetter", "alwaysWorse"]),
});

export const profileSchema = z.strictObject({
  schema: schemaVersion,
  name: z.string().min(1),
  gradeKeyId: id,
  allowsDecimalGrades: z.boolean(),
  /** Lessons per week of the subject in the class; the plugin suggests the planned numbers from it. Not used in the calculation. */
  hoursPerWeek: z.number().positive().max(MAX_HOURS_PER_WEEK).optional(),
  // Without any category no entry could count, and every entry would look misplaced.
  categories: z
    .array(categorySchema)
    .min(1, messages.validation.noCategories)
    .refine(hasUniqueIds, messages.validation.duplicateCategory),
  previousTerm: previousTermSchema.refine((rule) => rule.mode !== "share" || rule.value <= 100, messages.validation.shareRange),
  rounding: roundingSchema,
});

const categoryPatchSchema = categorySchema.partial();

export const profilePatchSchema = z.strictObject({
  name: z.string().min(1).optional(),
  gradeKeyId: id.optional(),
  allowsDecimalGrades: z.boolean().optional(),
  hoursPerWeek: z.number().positive().max(MAX_HOURS_PER_WEEK).optional(),
  // By ID, either as an object (see docs/schema.md) or as a list.
  categories: z
    .union([
      z.record(id, categoryPatchSchema.omit({ id: true })),
      z.array(categoryPatchSchema.required({ id: true })).refine(hasUniqueIds, messages.validation.duplicateCategory),
    ])
    .optional(),
  // No default for isLenient, so that a patch does not overwrite the field by accident.
  previousTerm: previousTermSchema.extend({ isLenient: z.boolean() }).partial().optional(),
  rounding: roundingSchema.partial().optional(),
});

export type Category = z.infer<typeof categorySchema>;
export type PreviousTermRule = z.infer<typeof previousTermSchema>;
export type RoundingRule = z.infer<typeof roundingSchema>["gradeFromAverage"];
export type Profile = z.infer<typeof profileSchema>;
export type ProfilePatch = z.infer<typeof profilePatchSchema>;
