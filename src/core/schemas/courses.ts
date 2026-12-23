import { z } from "zod";
import { messages } from "../messages.js";
import { hasUniqueIds, id, schemaVersion } from "./common.js";

export const trackSchema = z.enum(["A", "A-AV", "B", "C", "D-EF", "D-Q"]);

export const courseSchema = z.strictObject({
  id,
  className: id,
  subject: id,
  program: id,
  track: trackSchema,
  term: id,
  profileId: id,
});

export const coursesSchema = z.strictObject({
  schema: schemaVersion,
  courses: z.array(courseSchema).refine(hasUniqueIds, messages.validation.duplicateCourse),
});

export type Course = z.infer<typeof courseSchema>;
export type Courses = z.infer<typeof coursesSchema>;
