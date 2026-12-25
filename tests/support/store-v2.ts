/** A store in the data form of Classbinder 1.4 (schema 2), as objects and as files, for the migration tests. */
import type { GradeKey } from "../../src/core/index.js";
import type { StoreV2 } from "../../src/core/migrate/v3.js";
import { gradeKey, TERM } from "./fixtures.js";

export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const shippedKeys = [gradeKey("anlage-a"), gradeKey("anlage-b-c"), gradeKey("anlage-d-q")];
// An own key as 1.4 saved it: it replaces the shipped Anlage D key but knows nothing of rounding or Klausuren.
export const ownReplacingDQ: GradeKey = { ...gradeKey("anlage-d-q"), rounding: undefined, writtenName: undefined };
delete (ownReplacingDQ as Json).rounding;
delete (ownReplacingDQ as Json).writtenName;
export const ownKey: GradeKey = { ...gradeKey("anlage-b-c"), id: "key-1", name: "Eigener Schlüssel", steps: gradeKey("anlage-b-c").steps.map((s) => ({ ...s, minPercent: s.minPercent === 0 ? 0 : s.minPercent + 2 })) } as GradeKey;

const category = (id: string, name: string, weight: number, scale: string) => ({ id, name, weight, scale, aggregation: "mean", isActive: true });
export const v2Defaults = {
  schema: 2,
  name: "Grundeinstellung",
  gradeKeyId: "anlage-b-c",
  allowsDecimalGrades: false,
  categories: [{ ...category("written", "Schriftliche Leistung", 50, "percent"), isRequired: false }, category("participation", "Mitarbeit", 20, "grade"), category("assessment1", "Teilleistung 1", 20, "grade"), category("assessment2", "Teilleistung 2", 10, "grade")],
  previousTerm: { isActive: true, mode: "share", value: 20, basis: "final", isLenient: false },
  rounding: { gradeFromAverage: "truncateDecimal" },
};

export const TRACK_OF: Record<string, [string, string, string]> = {
  A: ["DW21-IT", "DW21", "track-a"],
  "A-AV": ["AX23-D", "AX23", "av"],
  B: ["EV21-IT", "EV21", "track-b"],
  C: ["BY25-M", "BY25", "track-c"],
  "D-EF": ["CZ21-IF", "CZ21", "track-d-ef"],
  "D-Q": ["CZ24-IF", "CZ24", "track-d-q"],
};
export const v2Course = (track: string, term = TERM) => {
  const [id, className, profileId] = TRACK_OF[track]!;
  return { id, className, subject: id.split("-")[1], program: "X", track, term, profileId };
};

export const STUDENTS = ["S01", "S02", "S03"];
const isPoints = (track: string) => track === "D-Q";
/** Entries, set grades and previous grades that touch every rule: percent and grade entries, a set category grade, a set overall grade. */
export function dataFor(course: Json) {
  const entries: Json[] = [];
  let n = 0;
  STUDENTS.forEach((studentId, s) => {
    const add = (categoryId: string, scale: string, value: number) => entries.push({ id: `e${++n}`, studentId, courseId: course.id, categoryId, scale, value });
    add("written", "percent", [95, 74.5, 49][s]!);
    add("written", "percent", [88, 66, 30][s]!);
    add("participation", "grade", [1, 2, 3][s]!);
    add("participation", "grade", [2, 3, 5][s]!);
    add("assessment1", "grade", [2, 2, 4][s]!);
    if (s !== 2) add("assessment2", "grade", [1, 3][s]!);
  });
  const manualGrades = [
    { studentId: "S03", courseId: course.id, term: course.term, level: "participation", grade: isPoints(course.track) ? 7 : 3, setOn: "2026-12-18" },
    { studentId: "S02", courseId: course.id, term: course.term, level: "overall", grade: isPoints(course.track) ? 9 : 2, setOn: "2026-12-18" },
  ];
  const previousGrades = [{ studentId: "S01", suggested: isPoints(course.track) ? 12 : 2 }, { studentId: "S02", suggested: isPoints(course.track) ? 6 : 4, manual: isPoints(course.track) ? 7 : 3 }];
  return { entries, manualGrades, previousGrades };
}

export const storeV2 = (tracks: string[], extra: { settings?: Json; keys?: GradeKey[] } = {}): StoreV2 => ({
  courses: { schema: 2, courses: tracks.map((t) => v2Course(t)) },
  settings: { schema: 2, defaults: v2Defaults, courses: {}, students: {}, ...(extra.settings ?? {}) },
  classes: Object.fromEntries(tracks.map((t) => [TRACK_OF[t]![1], { program: "X", track: t }])),
  gradeKeys: extra.keys ?? [...shippedKeys, ownKey],
});


/** The same store as the files of a data store folder (what 1.4 had written). */
export function v2Files(input: StoreV2, root = "noten"): Map<string, string> {
  const files = new Map<string, string>();
  const put = (path: string, value: unknown) => files.set(`${root}/${path}`, `${JSON.stringify(value, null, 2)}\n`);
  put("courses.json", input.courses);
  put("settings.json", input.settings);
  put("subjects.json", { schema: 2, subjects: [{ code: "IT" }, { code: "D" }] });
  for (const [name, info] of Object.entries(input.classes)) {
    if (info !== null) put(`classes/${name}/class.json`, info);
    put(`classes/${name}/members.json`, STUDENTS.map((studentId) => ({ studentId, from: "2026-08-17" })));
  }
  put("student-ids.json", STUDENTS.map((studentId) => ({ studentId, issuedOn: "2026-08-17" })));
  for (const course of (input.courses as Json).courses as Json[]) {
    const data = dataFor(course);
    put(`courses/${course.id}/entries.json`, { schema: 2, term: course.term, entries: data.entries });
    put(`courses/${course.id}/manual-grades.json`, data.manualGrades);
    put(`courses/${course.id}/previous-grades.json`, data.previousGrades);
  }
  for (const key of input.gradeKeys) if (!["anlage-a", "anlage-b-c"].includes(key.id) && !(key.id === "anlage-d-q" && key.rounding)) put(`grade-keys/${key.id}.json`, { ...key, schema: 2 });
  return files;
}
