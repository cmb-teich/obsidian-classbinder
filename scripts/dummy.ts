/** Creates reproducible, freely invented data for the course AX23-D. */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SEED = 20261219;
const STUDENT_COUNT = 24;
const GAP_PROBABILITY = 0.1;
const NOT_GRADED_PROBABILITY = 0.05;
const COURSE_ID = "AX23-D";
const TERM = "2026/27-1";

const PLAN = [
  { categoryId: "written", count: 2 },
  { categoryId: "participation", count: 6 },
  { categoryId: "assessment1", count: 1 },
  { categoryId: "assessment2", count: 1 },
] as const;

/** Small seeded random generator (mulberry32), no dependency. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = () => number;
export const integer = (random: Random, from: number, to: number) => from + Math.floor(random() * (to - from + 1));

function score(random: Random, categoryId: string, index: number) {
  if (categoryId !== "written") return { scale: "grade", value: integer(random, 1, 5) };
  if (index === 0) return { scale: "percent", value: integer(random, 25, 100) };
  return { scale: "points", value: integer(random, 10, 50), max: 50 };
}

const studentIdOf = (student: number) => `S${String(student).padStart(2, "0")}`;

const DEFAULT_STUDENTS = Array.from({ length: STUDENT_COUNT }, (_, i) => studentIdOf(i + 1));

export interface Schedule {
  /** Number of entries per category, e.g. more lessons than the default. */
  counts?: Partial<Record<(typeof PLAN)[number]["categoryId"], number>>;
  /** Same date for the whole class: the i-th entry of a category. */
  dateOf?: (categoryId: string, index: number) => string;
}

export function createEntries(
  random: Random,
  studentIds: readonly string[] = DEFAULT_STUDENTS,
  courseId = COURSE_ID,
  schedule: Schedule = {},
): object[] {
  const entries: object[] = [];
  const plan = PLAN.map((p) => ({ categoryId: p.categoryId, count: schedule.counts?.[p.categoryId] ?? p.count }));
  for (let student = 1; student <= studentIds.length; student++) {
    const studentId = studentIds[student - 1]!;
    for (const { categoryId, count } of plan) {
      for (let i = 0; i < count; i++) {
        // S03 deliberately has no second assessment, otherwise every tenth entry is missing at random.
        if (random() < GAP_PROBABILITY || (student === 3 && categoryId === "assessment2")) continue;
        const id = `e${String(entries.length + 1).padStart(3, "0")}`;
        const result = score(random, categoryId, i);
        const status = random() < NOT_GRADED_PROBABILITY ? { status: "notGraded" } : {};
        const randomDate = `2026-${i < 3 ? "11" : "12"}-${String(integer(random, 1, 18)).padStart(2, "0")}`;
        const date = schedule.dateOf?.(categoryId, i) ?? randomDate;
        entries.push({ id, studentId, courseId, categoryId, ...result, ...status, date });
      }
    }
  }
  return entries;
}

const category = (id: string, name: string, weight: number, scale: string) =>
  ({ id, name, weight, scale, aggregation: "mean", isActive: true });

export const settings = {
  schema: 2,
  defaults: {
    schema: 2,
    name: "AV-Standard",
    gradeKeyId: "anlage-b-c",
    // Tests and presentations are not whole grades; lessons stay whole in the view.
    allowsDecimalGrades: true,
    categories: [
      { ...category("written", "Schriftliche Leistung", 50, "percent"), isRequired: false },
      category("participation", "Mitarbeit", 20, "grade"),
      category("assessment1", "Teilleistung 1", 20, "grade"),
      category("assessment2", "Teilleistung 2", 10, "grade"),
    ],
    previousTerm: { isActive: true, mode: "share", value: 20, basis: "final", isLenient: false },
    rounding: { gradeFromAverage: "truncateDecimal" },
  },
  courses: {},
  students: { [COURSE_ID]: { S07: { previousTerm: { isActive: false } } } },
};

const courses = {
  schema: 2,
  courses: [
    { id: COURSE_ID, className: "AX23", subject: "D", program: "AV", track: "A-AV", term: TERM, profileId: "av" },
  ],
};

/** Results of the previous term; S04 got a grade set by hand that differs from the suggestion. */
export function createPreviousGrades(random: Random, studentIds: readonly string[] = DEFAULT_STUDENTS): object[] {
  return studentIds.map((studentId, i) => {
    const suggested = integer(random, 1, 5);
    return i === 3 ? { studentId, suggested, manual: Math.max(1, suggested - 1) } : { studentId, suggested };
  });
}

const manualGrades = [{ studentId: "S05", courseId: COURSE_ID, term: TERM, level: "overall", grade: 2, setOn: "2026-12-18" }];

export function generate(seed = SEED): Record<string, string> {
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  return {
    "settings.json": json(settings),
    "courses.json": json(courses),
    "entries.json": json({ schema: 2, term: TERM, entries: createEntries(mulberry32(seed)) }),
    "manual-grades.json": json(manualGrades),
    // Own random stream, so that the entries stay the same as before.
    "previous-grades.json": json(createPreviousGrades(mulberry32(seed + 1))),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = new URL("../fixtures/dummy/", import.meta.url);
  mkdirSync(target, { recursive: true });
  for (const [name, content] of Object.entries(generate())) writeFileSync(new URL(name, target), content);
}
