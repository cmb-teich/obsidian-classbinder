import { describe, expect, it } from "vitest";
import { explainStudent, gradeKeySchema, type Course, type GradeKey } from "../../src/core/index.js";
import { keyPath, saveKey } from "../../plugin/src/grade-keys.js";
import { previousGradesOf } from "../../plugin/src/next-term.js";
import { loadClasses, loadCourse, loadStore, type StoreData } from "../../plugin/src/store.js";
import { profile } from "../support/fixtures.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const CLOSED = "2026/27-1";
const OPEN = "2026/27-2";

/** The fixture store with one course per kind of key in the closed term and a copy of each in the open term (same entries). */
function vault() {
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

/** A real change of the key: the switch the other way and every limit two percent higher (the last stays 0). */
const changed = (key: GradeKey): GradeKey => {
  const shifted = key.steps.map((s) => ({ ...s, minPercent: s.minPercent === 0 ? 0 : s.minPercent + 2 }));
  const percent = key.type === "percentSteps" && key.calc === "percent";
  const half = !(key.halfToBetter ?? !percent);
  return gradeKeySchema.parse({ ...key, steps: shifted, halfToBetter: half }) as GradeKey;
};

const snapshot = async (files: MemoryFiles, store: StoreData, id: string) => {
  const data = await loadCourse(files, store, id);
  return {
    students: data.result.students.map((s) => ({ id: s.studentId, final: s.finalGrade, suggested: s.suggestedGrade, total: s.total?.toString() ?? null, decimal: s.decimalGrade, areas: s.categories.map((c) => [c.categoryId, c.value?.toString() ?? null]) })),
    steps: data.result.students.map((s) => explainStudent(s)),
    carried: previousGradesOf(data.result),
  };
};

describe("plugin: changing a grading key leaves a closed term as it was", () => {
  for (const kind of ["marks", "points", "percent"]) {
    for (const scope of ["newOnly", "all"] as const) {
      it(`${kind} key, “${scope}”: final grades, areas, derivation and the previous term carried on stay; the open term follows only with “all”`, async () => {
        const { files, kinds } = vault();
        const [, closedId, keyId] = kinds.find(([k]) => k === kind)!;
        const store = await loadStore(files, ROOT);
        const openId = `${closedId}-2`;
        const before = { closed: await snapshot(files, store, closedId!), open: await snapshot(files, store, openId) };
        expect(before.closed.students.length).toBeGreaterThan(5);
        expect(before.open.students.some((s) => s.final !== null)).toBe(true);
        expect(before.open).toEqual(before.closed);

        const key = store.gradeKeys.find((k) => k.id === keyId)!;
        const edited = changed(key);
        const classes = await loadClasses(files, ROOT, store.courses);
        const result = saveKey(store.settings, store.courses.courses, classes, store.gradeKeys, edited, scope, [CLOSED]);
        // what the administration writes
        files.files.set(keyPath(ROOT, result.key.id), JSON.stringify(result.key));
        if (result.previous) files.files.set(keyPath(ROOT, result.previous.id), JSON.stringify(result.previous));
        if (result.courses.length > 0) {
          const all = JSON.parse(files.files.get(`${ROOT}/courses.json`)!) as { courses: Course[] };
          all.courses = all.courses.map((c) => result.courses.find((p) => p.id === c.id) ?? c);
          files.files.set(`${ROOT}/courses.json`, JSON.stringify(all));
        }
        for (const [name, info] of Object.entries(result.classInfos)) files.files.set(`${ROOT}/classes/${name}/class.json`, JSON.stringify(info));

        const after = await loadStore(files, ROOT);
        expect(await snapshot(files, after, closedId!)).toEqual(before.closed);
        const open = await snapshot(files, after, openId);
        if (scope === "all") expect(open).not.toEqual(before.open);
        else expect(open).toEqual(before.open);
      });
    }
  }

  it("pins only the closed terms, and only courses that use the key", async () => {
    const { files } = vault();
    const store = await loadStore(files, ROOT);
    const course = (id: string, term: string, gradeKeyId: string): Course => ({ id, className: "AX23", subject: id, term, gradeKeyId });
    const courses = [course("A", CLOSED, "anlage-b-c"), course("B", OPEN, "anlage-b-c"), course("C", CLOSED, "anlage-a")];
    const key = store.gradeKeys.find((k) => k.id === "anlage-b-c")!;
    const edited = { ...key, name: key.name };
    const none = saveKey(store.settings, courses, [], store.gradeKeys, edited, "all", []);
    expect(none.courses).toEqual([]);
    expect(none.previous).toBeNull();
    const pinned = saveKey(store.settings, courses, [], store.gradeKeys, edited, "all", [CLOSED]);
    expect(pinned.courses.map((c) => c.id)).toEqual(["A"]);
    expect(pinned.courses[0]!.gradeKeyId).toBe(pinned.previous!.id);
    expect(pinned.key.id).toBe("anlage-b-c");
  });
});
