import { z } from "zod";
import { messages } from "../messages.js";
import { hasUniqueIds, id, pathName, schemaVersion } from "./common.js";

export const courseSchema = z.strictObject({
  id: pathName,
  className: pathName,
  subject: id,
  term: id,
  /** The grading key of the subject; a new subject takes the key of its class. */
  gradeKeyId: id,
});

export const coursesSchema = z.strictObject({
  schema: schemaVersion,
  courses: z.array(courseSchema).refine(hasUniqueIds, messages.validation.duplicateCourse),
});

export type Course = z.infer<typeof courseSchema>;
export type Courses = z.infer<typeof coursesSchema>;
