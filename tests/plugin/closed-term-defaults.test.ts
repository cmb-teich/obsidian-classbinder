import { describe, expect, it } from "vitest";
import { holdClosedTerms } from "../../plugin/src/catalog.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { type Profile, type Settings } from "../../src/core/index.js";
import { CLOSED, ROOT, snapshot, vault } from "../support/closed-vault.js";

const IDS = ["AX23-D", "CZ24-IF", "BY25-M"];

/** The settings as the term was closed with them: the previous term counts for everybody. */
const baseline = (settings: Settings): Settings => ({ ...settings, defaults: { ...settings.defaults, previousTerm: { ...settings.defaults.previousTerm, isActive: true } } });

const hintsOf = async (files: ReturnType<typeof vault>["files"], id: string) => {
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, id);
  return data.result.students.map((s) => [s.studentId, s.hints.map((h) => h.code).sort()]);
};

type Change = [name: string, change: (d: Profile) => Profile, movesGrades: boolean];
const changes: Change[] = [
  ["general weights", (d) => ({ ...d, categories: d.categories.map((c) => (c.id === "written" ? { ...c, weight: 20 } : c.id === "participation" ? { ...c, weight: 60 } : c)) }), true],
  ["an area switched off", (d) => ({ ...d, categories: d.categories.map((c) => (c.id === "participation" ? { ...c, isActive: false } : c)) }), true],
  ["previous term: share", (d) => ({ ...d, previousTerm: { ...d.previousTerm, value: 70 } }), true],
  ["previous term: off", (d) => ({ ...d, previousTerm: { ...d.previousTerm, isActive: false } }), true],
  ["previous term: lenient", (d) => ({ ...d, previousTerm: { ...d.previousTerm, isLenient: true } }), true],
  ["previous term: as a weight", (d) => ({ ...d, previousTerm: { ...d.previousTerm, mode: "weight", value: 200 } }), true],
  ["previous term: calculated grade", (d) => ({ ...d, previousTerm: { ...d.previousTerm, basis: "calculated" } }), false],
  ["rounding", (d) => ({ ...d, rounding: { gradeFromAverage: "alwaysWorse" } }), false],
  ["note on a missing written grade", (d) => ({ ...d, categories: d.categories.map((c) => (c.id === "written" ? { ...c, isRequired: !(c.isRequired ?? false) } : c)) }), false],
];

describe("plugin: changing the general settings leaves a closed term as it was", () => {
  it.each(changes)("%s", async (_name, change, movesGrades) => {
    const { files } = vault();
    const start = baseline((await loadStore(files, ROOT)).settings);
    files.files.set(`${ROOT}/settings.json`, JSON.stringify(start));
    const store = await loadStore(files, ROOT);
    const before = await Promise.all(IDS.flatMap((id) => [snapshot(files, store, id), snapshot(files, store, `${id}-2`)]));
    const hintsBefore = await Promise.all(IDS.flatMap((id) => [hintsOf(files, id), hintsOf(files, `${id}-2`)]));

    const changed: Settings = { ...start, defaults: change(start.defaults) };
    // without holding, the closed term would move with the defaults
    files.files.set(`${ROOT}/settings.json`, JSON.stringify(changed));
    const loose = await loadStore(files, ROOT);
    const moved = (await Promise.all(IDS.map((id) => snapshot(files, loose, id)))).some((s, i) => JSON.stringify(s) !== JSON.stringify(before[i * 2]));
    const hintsMoved = JSON.stringify(await Promise.all(IDS.map((id) => hintsOf(files, id)))) !== JSON.stringify(IDS.map((_, i) => hintsBefore[i * 2]));
    expect(moved || hintsMoved || !movesGrades, "the change is real").toBe(true);

    const held = holdClosedTerms(start, changed, store.courses.courses, [CLOSED], store.gradeKeys);
    files.files.set(`${ROOT}/settings.json`, JSON.stringify(held));
    const after = await loadStore(files, ROOT);
    for (const [i, id] of IDS.entries()) {
      expect(await snapshot(files, after, id), `${id} closed`).toEqual(before[i * 2]);
      expect(await hintsOf(files, id), `${id} hints`).toEqual(hintsBefore[i * 2]);
    }
    // the open copy follows the new defaults
    const open = await Promise.all(IDS.map((id) => snapshot(files, after, `${id}-2`)));
    if (movesGrades) expect(open.some((s, i) => JSON.stringify(s) !== JSON.stringify(before[i * 2 + 1]))).toBe(true);
  });

  it("area names are labels: grades stay, the derivation may use the new name", async () => {
    const { files } = vault();
    const store = await loadStore(files, ROOT);
    const before = (await snapshot(files, store, "AX23-D")).students;
    const changed: Settings = { ...store.settings, defaults: { ...store.settings.defaults, categories: store.settings.defaults.categories.map((c) => (c.id === "written" ? { ...c, name: "Klausur" } : c)) } };
    files.files.set(`${ROOT}/settings.json`, JSON.stringify(holdClosedTerms(store.settings, changed, store.courses.courses, [CLOSED], store.gradeKeys)));
    expect((await snapshot(files, await loadStore(files, ROOT), "AX23-D")).students).toEqual(before);
  });

  it("keeps the held values when the term is opened again, and leaves what a subject sets itself", async () => {
    const { files } = vault();
    const store = await loadStore(files, ROOT);
    const own = { ...store.settings, courses: { ...store.settings.courses, "AX23-D": { categories: { written: { weight: 33 } } } } };
    const changed: Settings = { ...own, defaults: { ...own.defaults, categories: own.defaults.categories.map((c) => (c.id === "written" ? { ...c, weight: 10 } : c)) } };
    const held = holdClosedTerms(own, changed, store.courses.courses, [CLOSED], store.gradeKeys);
    expect((held.courses["AX23-D"]!.categories as Record<string, { weight?: number }>).written!.weight).toBe(33);
    expect((held.courses["BY25-M"]!.categories as Record<string, { weight?: number }>).written!.weight).toBe(own.defaults.categories.find((c) => c.id === "written")!.weight);
    // opening the term again does not touch the settings
    expect(holdClosedTerms(held, held, store.courses.courses, [], store.gradeKeys)).toBe(held);
    expect(holdClosedTerms(own, own, store.courses.courses, [CLOSED], store.gradeKeys)).toBe(own);
  });
});
