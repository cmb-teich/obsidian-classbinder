/** Setting up a class: its subjects are ticked from the subject list (or typed), each with the key of the class. */
import { messages, type Course, type Courses, type SubjectCatalog } from "../../src/core/index.js";
import { AdminError, newCourse } from "./admin.js";
import { addCatalogSubject } from "./catalog.js";

const text = messages.plugin.admin;

export interface ClassSetup {
  className: string;
  program?: string | undefined;
  gradeKeyId: string;
  term: string;
  /** Codes ticked in the subject list. */
  subjects: readonly string[];
  /** New codes typed in, separated by commas; they join the subject list. */
  newSubjects: string;
}

const sameCode = (a: string, b: string) => a.toLocaleLowerCase("de") === b.toLocaleLowerCase("de");

/** The subjects of a new class as courses; typed codes that the list has already count as ticked, the others are added to the list. */
export function setupClass(courses: Courses, catalog: SubjectCatalog, input: ClassSetup): { courses: Courses; catalog: SubjectCatalog; created: Course[] } {
  let list = catalog;
  const codes = [...input.subjects];
  for (const typed of input.newSubjects.split(",").map((s) => s.trim()).filter((s) => s !== "")) {
    const known = list.subjects.find((s) => sameCode(s.code, typed));
    if (known) codes.push(known.code);
    else {
      list = addCatalogSubject(list, typed, "");
      codes.push(list.subjects.find((s) => sameCode(s.code, typed))!.code);
    }
  }
  let next = courses;
  const created: Course[] = [];
  for (const subject of codes) {
    const result = newCourse(next, { className: input.className, subject, program: input.program, gradeKeyId: input.gradeKeyId, term: input.term });
    next = result.courses;
    created.push(result.course);
  }
  return { courses: next, catalog: list, created };
}

/** One subject gets another key than its class. */
export function setCourseKey(courses: Courses, courseId: string, gradeKeyId: string): Courses {
  if (!courses.courses.some((c) => c.id === courseId)) throw new AdminError(text.courseUnknown(courseId));
  return { ...courses, courses: courses.courses.map((c) => (c.id === courseId ? { ...c, gradeKeyId } : c)) };
}
