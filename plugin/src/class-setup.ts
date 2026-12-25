/** Setting up a class: its subjects are ticked from the subject list, each with the key of the class. */
import { messages, type Course, type Courses } from "../../src/core/index.js";
import { AdminError, newCourse } from "./admin.js";

const text = messages.plugin.admin;

export interface ClassSetup {
  className: string;
  gradeKeyId: string;
  term: string;
  /** Codes ticked in the subject list. */
  subjects: readonly string[];
}

/** The subjects of a new class as courses, each with the key of the class. */
export function setupClass(courses: Courses, input: ClassSetup): { courses: Courses; created: Course[] } {
  const codes = [...input.subjects];
  let next = courses;
  const created: Course[] = [];
  for (const subject of codes) {
    const result = newCourse(next, { className: input.className, subject, gradeKeyId: input.gradeKeyId, term: input.term });
    next = result.courses;
    created.push(result.course);
  }
  return { courses: next, created };
}

/** One subject gets another key than its class. */
export function setCourseKey(courses: Courses, courseId: string, gradeKeyId: string): Courses {
  if (!courses.courses.some((c) => c.id === courseId)) throw new AdminError(text.courseUnknown(courseId));
  return { ...courses, courses: courses.courses.map((c) => (c.id === courseId ? { ...c, gradeKeyId } : c)) };
}

/** The choice that stands for "the key of the class" in the key list of a subject. */
export const CLASS_KEY = "@class";

/** What the key list of a subject shows as chosen: the class key counts as "like the class". */
export const shownKeyChoice = (courseKeyId: string, classKeyId: string | undefined) => (classKeyId !== undefined && courseKeyId === classKeyId ? CLASS_KEY : courseKeyId);

/** The key a saved choice stands for. */
export const chosenKeyId = (choice: string, classKeyId: string | undefined) => (choice === CLASS_KEY && classKeyId !== undefined ? classKeyId : choice);
