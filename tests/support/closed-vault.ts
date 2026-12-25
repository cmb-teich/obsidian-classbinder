import { explainStudent } from "../../src/core/index.js";
import { previousGradesOf } from "../../plugin/src/next-term.js";
import { loadCourse, type StoreData } from "../../plugin/src/store.js";
import type { Course } from "../../src/core/index.js";
import { MemoryFiles } from "../plugin/memory-files.js";

export const ROOT = "Classbinder";
export const CLOSED = "2026/27-1";
export const OPEN = "2026/27-2";

/** The fixture store with one course per kind of key in the closed term and a copy of each in the open term (same entries). */
export function vault() {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const courses = JSON.parse(files.files.get(`${ROOT}/courses.json`)!) as { courses: Course[] };
  courses.courses = courses.courses.filter((c) => c.id !== "AX23-D-26-27-2");
  const kinds: [string, string, string][] = [["marks", "AX23-D", "anlage-b-c"], ["points", "CZ24-IF", "anlage-d-q"], ["percent", "BY25-M", "ihk"]];
  for (const [, id, keyId] of kinds) {
    courses.courses = courses.courses.map((c) => (c.id === id ? { ...c, gradeKeyId: keyId } : c));
    const closed = courses.courses.find((c) => c.id === id)!;
    const copy = { ...closed, id: `${id}-2`, term: OPEN };
    courses.courses.push(copy);
    for (const file of ["entries", "manual-grades", "previous-grades"]) {
      const text = files.files.get(`${ROOT}/courses/${id}/${file}.json`);
      if (text === undefined) continue;
      files.files.set(`${ROOT}/courses/${copy.id}/${file}.json`, text.split(CLOSED).join(OPEN).split(`"${id}"`).join(`"${copy.id}"`));
    }
  }
  files.files.set(`${ROOT}/courses.json`, JSON.stringify(courses));
  // Settings of the subject and of its students follow the copy.
  const settings = JSON.parse(files.files.get(`${ROOT}/settings.json`)!) as { courses?: Record<string, unknown>; students?: Record<string, unknown> };
  for (const [, id] of kinds) for (const part of [settings.courses, settings.students]) if (part?.[id] !== undefined) part[`${id}-2`] = part[id];
  files.files.set(`${ROOT}/settings.json`, JSON.stringify(settings));
  return { files, kinds };
}

export const snapshot = async (files: MemoryFiles, store: StoreData, id: string) => {
  const data = await loadCourse(files, store, id);
  return {
    students: data.result.students.map((s) => ({ id: s.studentId, final: s.finalGrade, suggested: s.suggestedGrade, total: s.total?.toString() ?? null, decimal: s.decimalGrade, areas: s.categories.map((c) => [c.categoryId, c.value?.toString() ?? null]) })),
    // The line that lists what differs from the defaults is left out: it says "(Kurs)" for a held value, which is true.
    steps: data.result.students.map((s) => explainStudent(s).filter((line) => !line.startsWith("Abweichend von der Grundeinstellung"))),
    carried: previousGradesOf(data.result),
  };
};

