import { z } from "zod";
import { gradeLabelsSchema } from "./grade-labels.js";
import { id, schemaVersion, studentId } from "./common.js";
import { profilePatchSchema, profileSchema } from "./profile.js";

export const settingsSchema = z.strictObject({
  schema: schemaVersion,
  defaults: profileSchema,
  /** Names of the grades 1 to 6 for every key; missing: the usual wording. */
  gradeLabels: gradeLabelsSchema.optional(),
  courses: z.record(id, profilePatchSchema).default({}),
  students: z.record(id, z.record(studentId, profilePatchSchema)).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;
