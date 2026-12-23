import { z } from "zod";
import { id, schemaVersion, studentId } from "./common.js";
import { trackSchema } from "./courses.js";
import { profilePatchSchema, profileSchema } from "./profile.js";

export const settingsSchema = z.strictObject({
  schema: schemaVersion,
  defaults: profileSchema,
  courses: z.record(id, profilePatchSchema).default({}),
  students: z.record(id, z.record(studentId, profilePatchSchema)).default({}),
  /** Grade key per track where it differs from the track template (editable grading keys). */
  trackGradeKeys: z.partialRecord(trackSchema, id).optional(),
});

export type Settings = z.infer<typeof settingsSchema>;
