/**
 * Reads the data store (docs/data-storage.md) through FileAccess and calculates a course with the core.
 * Same layout as the command line option --store.
 */
import type { z } from "zod";
import { upgradeKeyIds } from "./legacy-ids.js";
import anlageA from "../../fixtures/grade-keys/anlage-a.json" with { type: "json" };
import anlageBC from "../../fixtures/grade-keys/anlage-b-c.json" with { type: "json" };
import anlageDEF from "../../fixtures/grade-keys/anlage-d-ef.json" with { type: "json" };
import anlageDQ from "../../fixtures/grade-keys/anlage-d-q.json" with { type: "json" };
import ihk from "../../fixtures/grade-keys/ihk.json" with { type: "json" };
import { GRADE_KEY_FOLDER, mergeGradeKeys } from "./grade-keys.js";
import { catalogOf } from "./catalog.js";
import {
  calculateCourse,
  classMembersSchema,
  coursesSchema,
  entriesSchema,
  GradingError,
  lessonNotesSchema,
  remarksSchema,
  manualGradesSchema,
  membershipsOfClass,
  membershipsSchema,
  classInfoSchema,
  subjectCatalogSchema,
  type SubjectCatalog,
  type ClassInfo,
  type ClassMember,
  checkStudentIds,
  REGISTER_FILE,
  studentIdRegisterSchema,
  type StudentIdProblem,
  type StudentIdRegister,
  type StudentIdUse,
  messages,
  previousGradesSchema,
  settingsSchema,
  type Course,
  type CourseResult,
  type CourseRun,
  type Courses,
  type Entries,
  gradeKeySchema,
  type GradeKey,
  type LessonNote,
  type Remark,
  type ManualGrade,
  type Membership,
  type Settings,
} from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";

export const SHIPPED_GRADE_KEYS = [anlageA, anlageBC, anlageDEF, anlageDQ, ihk] as GradeKey[];

/** A problem with the data, worded for the teacher; the view shows it instead of the table. */
export class StoreError extends Error {}

export interface StoreData {
  root: string;
  settings: Settings;
  courses: Courses;
  gradeKeys: GradeKey[];
  /** Every ID ever issued (student-ids.json); empty when the file is missing. */
  register: StudentIdRegister;
  /** IDs in use that are not registered, or registered with a wrong check digit. */
  idProblems: StudentIdProblem[];
  /** subjects.json plus the subjects courses use that it lacks. */
  subjects: SubjectCatalog;
}

export const SUBJECTS_PATH = (root: string) => `${root}/subjects.json`;

export interface CourseData {
  course: Course;
  entries: Entries;
  manualGrades: ManualGrade[];
  lessonNotes: LessonNote[];
  remarks: Remark[];
  result: CourseResult;
  /** The input of the calculation, to calculate variants (previous term with and without). */
  run: CourseRun;
  paths: { entries: string; manualGrades: string; lessonNotes: string; remarks: string };
}

export const coursePaths = (root: string, courseId: string) => ({
  entries: `${root}/courses/${courseId}/entries.json`,
  manualGrades: `${root}/courses/${courseId}/manual-grades.json`,
  previousGrades: `${root}/courses/${courseId}/previous-grades.json`,
  memberships: `${root}/courses/${courseId}/memberships.json`,
  lessonNotes: `${root}/courses/${courseId}/lesson-notes.json`,
  remarks: `${root}/courses/${courseId}/remarks.json`,
});

async function readJson(files: FileAccess, path: string): Promise<unknown> {
  const content = await files.read(path);
  if (content === null) return undefined;
  if (content.trim() === "") throw new StoreError(messages.cli.emptyFile(path));
  try {
    return upgradeKeyIds(JSON.parse(content.replace(/^\uFEFF/, "")), path.includes(`/${GRADE_KEY_FOLDER}/`));
  } catch (error) {
    throw new StoreError(messages.cli.invalidJson(path, (error as Error).message));
  }
}

function parse<T extends z.ZodType>(path: string, data: unknown, schema: T): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  throw new StoreError(messages.cli.fileIssue(path, messages.cli.field(issue.path.map(String).join(".")), issue.message));
}

async function required<T extends z.ZodType>(files: FileAccess, path: string, schema: T): Promise<z.infer<T>> {
  const data = await readJson(files, path);
  if (data === undefined) throw new StoreError(messages.cli.fileMissing(path));
  return parse(path, data, schema);
}

async function optional<T extends z.ZodType>(files: FileAccess, path: string, schema: T): Promise<z.infer<T> | undefined> {
  const data = await readJson(files, path);
  return data === undefined ? undefined : parse(path, data, schema);
}

/** The store's own grade keys win; otherwise the shipped keys of the school. Keys are checked by the core (E05). */
async function gradeKeysOf(files: FileAccess, root: string): Promise<GradeKey[]> {
  const paths = (await files.list(`${root}/${GRADE_KEY_FOLDER}`)).filter((p) => p.endsWith(".json")).sort();
  const own = await Promise.all(paths.map((path) => required(files, path, gradeKeySchema)));
  return mergeGradeKeys(SHIPPED_GRADE_KEYS, own);
}

/** Where each student ID is used: class lists and the own lists of courses. */
async function idUses(files: FileAccess, root: string, courses: Courses): Promise<StudentIdUse[]> {
  const uses: StudentIdUse[] = [];
  for (const className of [...new Set(courses.courses.map((c) => c.className))]) {
    const where = `${root}/classes/${className}/members.json`;
    const members = (await optional(files, where, classMembersSchema)) ?? [];
    uses.push(...members.map((m) => ({ studentId: m.studentId, where })));
  }
  for (const course of courses.courses) {
    const where = coursePaths(root, course.id).memberships;
    const own = (await optional(files, where, membershipsSchema)) ?? [];
    uses.push(...own.map((m) => ({ studentId: m.studentId, where })));
  }
  return uses;
}

export interface AdminClass {
  name: string;
  /** classes/<name>/class.json; null when the class only exists through its courses. */
  info: ClassInfo | null;
  members: ClassMember[];
}

export const REGISTER_PATH = (root: string) => `${root}/${REGISTER_FILE}`;

export const classPaths = (root: string, className: string) => ({
  info: `${root}/classes/${className}/class.json`,
  members: `${root}/classes/${className}/members.json`,
});

/** Every class: the folders in classes/ and the classes named in courses.json, sorted. */
export async function loadClasses(files: FileAccess, root: string, courses: Courses): Promise<AdminClass[]> {
  const folders = (await files.folders(`${root}/classes`)).map((f) => f.slice(f.lastIndexOf("/") + 1));
  const names = [...new Set([...folders, ...courses.courses.map((c) => c.className)])].sort((a, b) => a.localeCompare(b, "de"));
  return Promise.all(
    names.map(async (name) => {
      const paths = classPaths(root, name);
      const info = (await optional(files, paths.info, classInfoSchema)) ?? null;
      const members = (await optional(files, paths.members, classMembersSchema)) ?? [];
      return { name, info, members };
    }),
  );
}

export async function loadStore(files: FileAccess, root: string): Promise<StoreData> {
  const courses = await required(files, `${root}/courses.json`, coursesSchema);
  const settings = await required(files, `${root}/settings.json`, settingsSchema);
  const register = (await optional(files, REGISTER_PATH(root), studentIdRegisterSchema)) ?? [];
  const idProblems = checkStudentIds(register, await idUses(files, root, courses));
  const subjects = catalogOf((await optional(files, SUBJECTS_PATH(root), subjectCatalogSchema)) ?? null, courses);
  return { root, settings, courses, gradeKeys: await gradeKeysOf(files, root), register, idProblems, subjects };
}

/** A course with its own memberships.json uses it; otherwise the list of its class. */
async function membersOf(files: FileAccess, root: string, course: Course): Promise<Membership[] | undefined> {
  const own = await optional(files, coursePaths(root, course.id).memberships, membershipsSchema);
  if (own) return own;
  const members = await optional(files, `${root}/classes/${course.className}/members.json`, classMembersSchema);
  return members && membershipsOfClass(members, course.id);
}

export async function loadCourse(files: FileAccess, store: StoreData, courseId: string): Promise<CourseData> {
  const course = store.courses.courses.find((c) => c.id === courseId);
  if (!course) throw new StoreError(messages.cli.unknownCourse(courseId, `${store.root}/courses.json`));
  const paths = coursePaths(store.root, courseId);
  const entries = await required(files, paths.entries, entriesSchema);
  const manualGrades = (await optional(files, paths.manualGrades, manualGradesSchema)) ?? [];
  const lessonNotes = (await optional(files, paths.lessonNotes, lessonNotesSchema)) ?? [];
  const remarks = (await optional(files, paths.remarks, remarksSchema)) ?? [];
  const run: CourseRun = {
    courseId,
    term: course.term,
    settings: store.settings,
    courses: store.courses,
    entries,
    gradeKeys: store.gradeKeys,
    manualGrades,
    previousGrades: await optional(files, paths.previousGrades, previousGradesSchema),
    memberships: await membersOf(files, store.root, course),
  };
  try {
    return { course, entries, manualGrades, lessonNotes, remarks, result: calculateCourse(run), run, paths };
  } catch (error) {
    if (error instanceof GradingError) throw new StoreError(error.message);
    throw error;
  }
}
