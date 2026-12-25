/**
 * Creates the reproducible dummy data store (N2): one folder per course, random student IDs,
 * and a separate key file ID → invented name that never enters the store or the repository.
 * Layout: docs/data-storage.md.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createStudentIds } from "../src/core/index.js";
import { createEntries, createPreviousGrades, mulberry32, settings as dummySettings } from "./dummy.js";

const SEED = 20261220;
const TERM = "2026/27-1";
const TERM_START = "2026-08-01";
const LATE_START = "2026-11-02";
const SET_ON = "2026-12-18";
const KEY_FILE_HEADER = "studentId;name";

/** Classes with their size; each subject of a class shares the class list. */
const CLASSES = [
  { name: "AX23", size: 24, program: "AV", gradeKeyId: "anlage-b-c" },
  { name: "BY25", size: 20, program: "BFS", gradeKeyId: "anlage-b-c" },
  // Q1 of the vocational grammar school: points 15 to 0 (Anlage D).
  { name: "CZ24", size: 16, program: "BG", gradeKeyId: "anlage-d-q" },
] as const;

/** `group` takes a part of the class (support course) and gives the course its own memberships.json. */
const COURSES = [
  { id: "AX23-D", className: "AX23", subject: "D", program: "AV", term: TERM, gradeKeyId: "anlage-b-c" },
  { id: "AX23-E", className: "AX23", subject: "E", program: "AV", term: TERM, gradeKeyId: "anlage-b-c", group: [2, 9] },
  { id: "BY25-M", className: "BY25", subject: "M", program: "BFS", term: TERM, gradeKeyId: "anlage-b-c" },
  { id: "CZ24-IF", className: "CZ24", subject: "IF", program: "BG", term: TERM, gradeKeyId: "anlage-d-q" },
] as const;

/** The next term, created but still empty, so that the term choice has something to show. */
const NEXT_TERM = "2026/27-2";
const NEXT_COURSE = { id: "AX23-D-26-27-2", className: "AX23", subject: "D", program: "AV", term: NEXT_TERM, gradeKeyId: "anlage-b-c" };

function emptyCourseFiles(course: typeof NEXT_COURSE): Record<string, string> {
  const folder = `courses/${course.id}`;
  return {
    [`${folder}/entries.json`]: json({ schema: 3, term: course.term, entries: [] }),
    [`${folder}/manual-grades.json`]: json([]),
    [`${folder}/previous-grades.json`]: json([]),
  };
}

type DummyCourse = (typeof COURSES)[number];

/** The subject list; SA has no class yet, to show an unused subject. */
const SUBJECTS = {
  schema: 3,
  subjects: [
    { code: "IF", name: "Informatik" },
    { code: "E", name: "Englisch" },
    { code: "M", name: "Mathematik" },
    { code: "D", name: "Deutsch" },
    { code: "BI", name: "Biologie" },
  ],
};

/** `group` only steers the generator and is not part of courses.json. */
const withoutGroup = (course: DummyCourse) => {
  const { group: _group, ...rest } = course as DummyCourse & { group?: unknown };
  return rest;
};

const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

/** Splits one list of fresh IDs into the classes, so that no ID appears twice. */
function studentsPerClass(): Map<string, string[]> {
  const total = CLASSES.reduce((sum, c) => sum + c.size, 0);
  const ids = createStudentIds(total, [], mulberry32(SEED));
  let start = 0;
  return new Map(CLASSES.map((c) => [c.name, ids.slice(start, (start += c.size))]));
}

/** In BY25 the last student joined late and has no grade yet. */
const isLate = (className: string, index: number, size: number) => className === "BY25" && index === size - 1;

function classFiles(className: string, studentIds: string[]): Record<string, string> {
  const members = studentIds.map((studentId, i) => ({
    studentId, from: isLate(className, i, studentIds.length) ? LATE_START : TERM_START,
  }));
  const { program, gradeKeyId } = CLASSES.find((c) => c.name === className)!;
  return { [`classes/${className}/members.json`]: json(members), [`classes/${className}/class.json`]: json({ gradeKeyId, program }) };
}

const LESSONS = 7;
const DAY_MS = 86_400_000;
const FIRST_WEEK = Date.UTC(2026, 10, 2); // Monday, 2 November 2026
/** Fixed dates for the whole class, like real school life (the weekday differs per course). */
const ASSESSMENT_WEEKS: Record<string, number[]> = { written: [2, 6], assessment1: [3], assessment2: [5] };

function scheduleOf(courseIndex: number) {
  const day = (week: number) => new Date(FIRST_WEEK + (week * 7 + courseIndex) * DAY_MS).toISOString().slice(0, 10);
  return {
    counts: { participation: LESSONS },
    // One lesson a week; tests and assessments in their own week, on the same weekday.
    dateOf: (categoryId: string, i: number) => day(ASSESSMENT_WEEKS[categoryId]?.[i] ?? i),
  };
}

export type DummyLanguage = "de" | "en";

/** Free texts a teacher would type, in the language of the screenshots; the plugin never translates them. */
const FREE_TEXTS = {
  de: {
    remarks: ["Sehr gute Erklärung des Fehlers an der Tafel.", "Material vergessen, danach gut mitgearbeitet.", "Hat der Gruppe beim Einstieg geholfen."],
    topics: { assessment1: "Präsentation", assessment2: "Projekt" } as Record<string, string>,
    subjects: { IF: "Informatik", E: "Englisch", M: "Mathematik", D: "Deutsch", BI: "Biologie" } as Record<string, string>,
  },
  en: {
    remarks: ["Explained the mistake on the board very well.", "Forgot materials, then worked well.", "Helped the group get started."],
    topics: { assessment1: "Presentation", assessment2: "Project" } as Record<string, string>,
    subjects: { IF: "Computer science", E: "English", M: "Mathematics", D: "German", BI: "Biology" } as Record<string, string>,
  },
};

/** A few invented remarks per student and lesson, so the side panel shows how they look. */
function dummyRemarks(courseId: string, students: readonly string[], language: DummyLanguage) {
  const [a, b, c] = FREE_TEXTS[language].remarks;
  return [
    { studentId: students[0]!, courseId, date: "2026-11-23", note: a },
    { studentId: students[0]!, courseId, date: "2026-12-07", note: b },
    { studentId: students[1]!, courseId, date: "2026-12-07", note: c },
  ];
}

/** Additions as a teacher would type them, so tables and grade sheets show "Teilleistung 1 (Präsentation)". */
const withTopics = (entries: object[], language: DummyLanguage) =>
  entries.map((e) => {
    const topic = FREE_TEXTS[language].topics[(e as { categoryId: string }).categoryId];
    return topic ? { ...e, kind: topic } : e;
  });

function courseFiles(course: DummyCourse, classIds: string[], index: number, language: DummyLanguage): Record<string, string> {
  const isFirst = index === 0;
  const students = "group" in course ? classIds.slice(...course.group) : classIds;
  const graded = students.filter((_, i) => !isLate(course.className, i, students.length));
  const manual = isFirst ? [{ studentId: students[4]!, courseId: course.id, term: TERM, level: "overall", grade: 2, setOn: SET_ON }] : [];
  const folder = `courses/${course.id}`;
  const own = "group" in course
    ? { [`${folder}/memberships.json`]: json(students.map((studentId) => ({ studentId, courseId: course.id, from: TERM_START }))) }
    : {};
  return {
    [`${folder}/entries.json`]: json({ schema: 3, term: TERM, entries: withTopics(createEntries(mulberry32(SEED + 1 + index), graded, course.id, scheduleOf(index)), language) }),
    [`${folder}/manual-grades.json`]: json(manual),
    [`${folder}/previous-grades.json`]: json(isFirst ? createPreviousGrades(mulberry32(SEED + 10), students) : []),
    ...(isFirst ? { [`${folder}/remarks.json`]: json(dummyRemarks(course.id, students, language)) } : {}),
    ...own,
  };
}

export function generateStore(language: DummyLanguage = "de"): { files: Record<string, string>; keyFile: string } {
  const students = studentsPerClass();
  const [first] = COURSES;
  // the previous term is shown but only counts for the students he ticks.
  const ids = students.get(first.className)!;
  // The written note is not required by default (the pre-vocational class AX23 does not need it); the other subjects say so.
  const writtenRequired = { categories: { written: { isRequired: true } } };
  const defaults = {
    ...dummySettings.defaults,
    previousTerm: { ...dummySettings.defaults.previousTerm, isActive: false },
  };
  const settings = {
    ...dummySettings,
    defaults,
    courses: { "BY25-M": writtenRequired, "CZ24-IF": writtenRequired },
    students: { [first.id]: Object.fromEntries([ids[2]!, ids[6]!].map((id) => [id, { previousTerm: { isActive: true } }])) },
  };
  const files: Record<string, string> = {
    "settings.json": json(settings),
    "student-ids.json": json([...students.values()].flat().map((studentId) => ({ studentId, issuedOn: TERM_START }))),
    "courses.json": json({ schema: 3, courses: [...COURSES.map(withoutGroup), NEXT_COURSE] }),
    "subjects.json": json({ ...SUBJECTS, subjects: SUBJECTS.subjects.map((s) => ({ ...s, name: FREE_TEXTS[language].subjects[s.code] ?? s.name })) }),
    ...Object.assign({}, ...[...students].map(([className, ids]) => classFiles(className, ids))),
    ...Object.assign({}, ...COURSES.map((course, i) => courseFiles(course, students.get(course.className)!, i, language))),
    ...emptyCourseFiles(NEXT_COURSE),
  };
  // Numbered per class (at most 30 people), like a real class list.
  const names = [...students.values()].flatMap((ids) => ids.map((id, i) => `${id};Testperson ${String(i + 1).padStart(2, "0")}`));
  return { files, keyFile: [KEY_FILE_HEADER, ...names].join("\n") + "\n" };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { files, keyFile } = generateStore();
  const write = (path: string, content: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const [path, content] of Object.entries(files)) write(`${root}fixtures/store/${path}`, content);
  // The key file goes to out/ (ignored by git): names never enter the repository, not even invented ones.
  write(`${root}out/dummy-key.csv`, keyFile);
}
