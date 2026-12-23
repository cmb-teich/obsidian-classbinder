import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import {
  classMembersSchema,
  coursesSchema,
  entriesSchema,
  manualGradesSchema,
  membershipsOfClass,
  membershipsSchema,
  messages,
  previousGradesSchema,
  settingsSchema,
  type Course,
  type CourseRun,
  type GradeKey,
  type InputSource,
  type Membership,
} from "../core/index.js";
import { FOLDER_NAME, type InputPaths, type Options } from "./arguments.js";
import { InputError } from "./input-error.js";

/** Standard file names inside the data folder (docs/glossary.md). */
const FILE_NAMES: Record<Exclude<keyof InputPaths, "gradeKeys">, string> = {
  settings: "settings.json",
  courses: "courses.json",
  entries: "entries.json",
  manualGrades: "manual-grades.json",
  previousGrades: "previous-grades.json",
  memberships: "memberships.json",
};

/** The grade keys of the school are public and ship with the repository. */
const DEFAULT_GRADE_KEYS = fileURLToPath(new URL("../../fixtures/grade-keys/", import.meta.url));

const OPTIONAL = ["manualGrades", "previousGrades", "memberships"] as const;

/** Files that belong to one course; in a store they lie in courses/<course-id>/. */
const COURSE_FILES = new Set<keyof typeof FILE_NAMES>(["entries", "manualGrades", "previousGrades", "memberships"]);
const STORE_COURSES = "courses";
const STORE_GRADE_KEYS = "grade-keys";
const STORE_CLASSES = "classes";
const CLASS_MEMBERS = "members.json";

/** Folder of each file: the data folder, or in a store its root and the course's folder. */
function folderOf(key: keyof typeof FILE_NAMES, { data, store, courseId }: Options): string {
  if (store === undefined) return data;
  return COURSE_FILES.has(key) ? join(store, STORE_COURSES, courseId) : store;
}

/** The store's own grade keys win; otherwise the shipped keys of the school. */
function gradeKeyFolder({ store, files }: Options): string {
  if (files.gradeKeys !== undefined) return files.gradeKeys;
  const inStore = store === undefined ? undefined : join(store, STORE_GRADE_KEYS);
  return inStore !== undefined && existsSync(inStore) ? inStore : DEFAULT_GRADE_KEYS;
}

/** Paths given explicitly must exist; optional standard files may be missing. */
export function resolvePaths(options: Options): InputPaths {
  const { files } = options;
  const standard = (key: keyof typeof FILE_NAMES) => join(folderOf(key, options), FILE_NAMES[key]);
  const fromData = (key: keyof typeof FILE_NAMES) => files[key] ?? standard(key);
  const optional = (key: (typeof OPTIONAL)[number]) => {
    if (files[key] !== undefined) return files[key];
    const path = standard(key);
    return existsSync(path) ? path : undefined;
  };
  return {
    settings: fromData("settings"),
    courses: fromData("courses"),
    entries: fromData("entries"),
    manualGrades: optional("manualGrades"),
    previousGrades: optional("previousGrades"),
    memberships: optional("memberships"),
    gradeKeys: gradeKeyFolder(options),
  };
}

function readJson(path: string): unknown {
  if (!existsSync(path)) throw new InputError(messages.cli.fileMissing(path));
  const content = readFileSync(path, "utf8");
  if (content.trim() === "") throw new InputError(messages.cli.emptyFile(path));
  try {
    return JSON.parse(content);
  } catch (error) {
    throw new InputError(messages.cli.invalidJson(path, (error as Error).message));
  }
}

type Path = readonly PropertyKey[];

/** Text of a value from a file for a message; anything that is no plain text or number (an object, a list) has none. */
function plainText(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : undefined;
}

/** "Eintrag e004, Feld value" where an entry can be named, otherwise the path of the field. */
function locationOf(data: unknown, path: Path): string {
  const field = (rest: Path) => (rest.length === 0 ? "" : messages.cli.field(rest.map(String).join(".")));
  const [first, second, ...rest] = path;
  if (first === "entries" && typeof second === "number") {
    const entry = (data as { entries?: { id?: unknown }[] }).entries?.[second];
    return messages.cli.entry(plainText(entry?.id) ?? String(second + 1), field(rest));
  }
  if (Array.isArray(data) && typeof first === "number") {
    const item = data[first] as { studentId?: unknown } | undefined;
    return messages.cli.listItem(first + 1, plainText(item?.studentId) ?? "", field(path.slice(1)));
  }
  return path.length === 0 ? messages.cli.wholeFile : field(path);
}

function parseFile<T extends z.ZodType>(path: string, schema: T): z.infer<T> {
  const data = readJson(path);
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  throw new InputError(messages.cli.fileIssue(path, locationOf(data, issue.path), issue.message));
}

const parseOptional = <T extends z.ZodType>(path: string | undefined, schema: T): z.infer<T> | undefined =>
  path === undefined ? undefined : parseFile(path, schema);

/** Keys are checked by the core where they are used (E05), so an unused broken key does not stop the run. */
function readGradeKeys(folder: string): GradeKey[] {
  if (!existsSync(folder)) throw new InputError(messages.cli.fileMissing(folder));
  const names = readdirSync(folder).filter((name) => name.endsWith(".json")).sort();
  return names.map((name) => readJson(join(folder, name)) as GradeKey);
}

export interface LoadedInput {
  run: CourseRun;
  /** Path per input kind, to name the file in error messages of the core. */
  fileOf: Partial<Record<InputSource, string>>;
}

/**
 * In a store, all subjects of a class share its list classes/<class>/members.json;
 * a course with its own memberships.json (e.g. a support group) uses that one instead.
 */
function classMembers(paths: InputPaths, { store }: Options, course: Course): { path: string; memberships: Membership[] } | undefined {
  if (store === undefined || paths.memberships !== undefined) return undefined;
  if (!FOLDER_NAME.test(course.className)) throw new InputError(messages.cli.classNotFolderName(course.className, paths.courses));
  const path = join(store, STORE_CLASSES, course.className, CLASS_MEMBERS);
  if (!existsSync(path)) return undefined;
  return { path, memberships: membershipsOfClass(parseFile(path, classMembersSchema), course.id) };
}

export function loadInput(options: Options): LoadedInput {
  const resolved = resolvePaths(options);
  const courses = parseFile(resolved.courses, coursesSchema);
  const course = courses.courses.find((c) => c.id === options.courseId);
  if (!course) throw new InputError(messages.cli.unknownCourse(options.courseId, resolved.courses));
  const shared = classMembers(resolved, options, course);
  const paths = shared ? { ...resolved, memberships: shared.path } : resolved;
  const run: CourseRun = {
    courseId: course.id,
    term: options.term ?? course.term,
    settings: parseFile(paths.settings, settingsSchema),
    courses,
    entries: parseFile(paths.entries, entriesSchema),
    gradeKeys: readGradeKeys(paths.gradeKeys),
    manualGrades: parseOptional(paths.manualGrades, manualGradesSchema),
    previousGrades: parseOptional(paths.previousGrades, previousGradesSchema),
    memberships: shared ? shared.memberships : parseOptional(paths.memberships, membershipsSchema),
  };
  return { run, fileOf: paths };
}
