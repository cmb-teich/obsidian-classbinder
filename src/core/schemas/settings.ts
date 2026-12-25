import { z } from "zod";
import { id, schemaVersion, studentId } from "./common.js";
import { profilePatchSchema, profileSchema } from "./profile.js";

export const settingsSchema = z.strictObject({
  schema: schemaVersion,
  defaults: profileSchema,
  courses: z.record(id, profilePatchSchema).default({}),
  students: z.record(id, z.record(studentId, profilePatchSchema)).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;
