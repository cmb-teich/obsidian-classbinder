import { describe, expect, it } from "vitest";
import { explainStudent, gradeKeySchema, type Course, type GradeKey } from "../../src/core/index.js";
import { keyPath, saveKey } from "../../plugin/src/grade-keys.js";
import { previousGradesOf } from "../../plugin/src/next-term.js";
import { loadClasses, loadCourse, loadStore, type StoreData } from "../../plugin/src/store.js";
import { profile } from "../support/fixtures.js";
import { CLOSED, OPEN, ROOT, snapshot, vault } from "../support/closed-vault.js";


/** A real change of the key: the switch the other way and every limit two percent higher (the last stays 0). */
const changed = (key: GradeKey): GradeKey => {
  const shifted = key.steps.map((s) => ({ ...s, minPercent: s.minPercent === 0 ? 0 : s.minPercent + 2 }));
  const percent = key.type === "percentSteps" && key.calc === "percent";
  const half = !(key.halfToBetter ?? !percent);
  return gradeKeySchema.parse({ ...key, steps: shifted, halfToBetter: half }) as GradeKey;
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
