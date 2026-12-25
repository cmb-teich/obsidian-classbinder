/** Setting up a class: its subjects are ticked from the subject list (or typed), each with the key of the class. */
import { messages, type Course, type Courses, type SubjectCatalog } from "../../src/core/index.js";
import { AdminError, newCourse } from "./admin.js";
import { addCatalogSubject } from "./catalog.js";

const text = messages.plugin.admin;

export interface ClassSetup {
  className: string;
  gradeKeyId: string;
  term: string;
  /** Codes ticked in the subject list. */
  subjects: readonly string[];
  /** New codes typed in, separated by commas; they join the subject list. */
  newSubjects: string;
  /** The name of the new subject, when exactly one was typed. */
  newSubjectName?: string;
}

const sameCode = (a: string, b: string) => a.toLocaleLowerCase("de") === b.toLocaleLowerCase("de");

/** The subjects of a new class as courses; typed codes that the list has already count as ticked, the others are added to the list. */
export function setupClass(courses: Courses, catalog: SubjectCatalog, input: ClassSetup): { courses: Courses; catalog: SubjectCatalog; created: Course[] } {
  let list = catalog;
  const codes = [...input.subjects];
  const typedCodes = input.newSubjects.split(",").map((s) => s.trim()).filter((s) => s !== "");
  const name = typedCodes.length === 1 ? (input.newSubjectName ?? "").trim() : "";
  for (const typed of typedCodes) {
    const known = list.subjects.find((s) => sameCode(s.code, typed));
    if (known) codes.push(known.code);
    else {
      list = addCatalogSubject(list, typed, name);
      codes.push(list.subjects.find((s) => sameCode(s.code, typed))!.code);
    }
  }
  let next = courses;
  const created: Course[] = [];
  for (const subject of codes) {
    const result = newCourse(next, { className: input.className, subject, gradeKeyId: input.gradeKeyId, term: input.term });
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

/** The choice that stands for "the key of the class" in the key list of a subject. */
export const CLASS_KEY = "@class";

/** What the key list of a subject shows as chosen: the class key counts as "like the class". */
export const shownKeyChoice = (courseKeyId: string, classKeyId: string | undefined) => (classKeyId !== undefined && courseKeyId === classKeyId ? CLASS_KEY : courseKeyId);

/** The key a saved choice stands for. */
export const chosenKeyId = (choice: string, classKeyId: string | undefined) => (choice === CLASS_KEY && classKeyId !== undefined ? classKeyId : choice);
