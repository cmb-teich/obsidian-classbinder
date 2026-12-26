import { describe, expect, it } from "vitest";
import { areaShown, buildTable, calculatedShown, participationTrend, shortName, sortRows } from "../../plugin/src/table-model.js";
import { calculateStudent, formatSetGrade, Fraction } from "../../src/core/index.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";
import { gradeKey, profile } from "../support/fixtures.js";
import { graded } from "../support/grading.js";
import type { Entry } from "../../src/core/index.js";

const ROOT = "Classbinder";

async function table(courseId: string, names = new Map<string, string>(), showNames = true) {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  return buildTable(store, await loadCourse(files, store, courseId), names, showNames);
}

describe("plugin: an area in the percent way reads grade (percent)", () => {
  const rules = profile();
  rules.gradeKeyId = "ihk";
  rules.allowsDecimalGrades = true;
  const shown = (entries: Entry[], manual: { grade: number }[] = []) => {
    const result = calculateStudent({
      profile: rules, gradeKey: gradeKey("ihk"), entries,
      manualGrades: manual.map((m, i) => ({ id: `m${i}`, studentId: "S01", courseId: "AX23-D", level: "participation", ...m })) as never,
    });
    return (id: string) => areaShown(result.basis, result.categories.find((c) => c.categoryId === id));
  };
  const percent = (value: number) => graded("written", value, { scale: "percent" });

  it("gives a whole grade for percent entries: 92 % is a 1 in the table of the IHK", () => {
    expect(shown([percent(92)])("written")).toBe("1 (92 %)");
    expect(shown([graded("written", 17, { scale: "points", max: 30 })])("written")).toMatch(/^\d \(\d+(,\d)? %\)$/);
  });
  it("gives the mean of grades with one decimal, and a set grade the same", () => {
    const grades = shown([graded("assessment1", 2), graded("assessment1", 4)])("assessment1");
    expect(grades).toMatch(/^3,0 \(\d+(,\d)? %\)$/);
    expect(shown([], [{ grade: 4 }])("participation")).toMatch(/^4,0 \(\d+(,\d)? %\)$/);
  });
  it("shows the calculated value of an area as grade and as text, for the field of the own grade", () => {
    const result = calculateStudent({ profile: rules, gradeKey: gradeKey("ihk"), entries: [graded("participation", 2), graded("participation", 2), graded("participation", 3)], manualGrades: [{ id: "m", studentId: "S01", courseId: "AX23-D", level: "participation", grade: 5 }] as never });
    const area = result.categories.find((c) => c.categoryId === "participation");
    expect(calculatedShown("percent", area)).toEqual({ grade: "2,3", text: expect.stringMatching(/^2,3 \(\d+(,\d)? %\)$/) });
    // The grade set by the teacher does not change what is calculated.
    expect(areaShown("percent", area)).toMatch(/^5,0 /);
    expect(calculatedShown("percent", undefined)).toEqual({ grade: "", text: "–" });
  });
  it("is plain for the way of grades and empty without a result", () => {
    expect(areaShown("grades", undefined)).toBe("–");
  });
});

describe("plugin: table of a course", () => {
  it("has one column per category with its weight and a previous-term column", async () => {
    const t = await table("AX23-D");
    expect(t.columns.map((c) => [c.name, c.weight])).toEqual([
      ["Schriftliche Leistung", "50 %"], ["Teilleistung 1", "20 %"], ["Teilleistung 2", "10 %"], ["Mitarbeit", "20 %"],
    ]);
    expect(t.previousTerm).toEqual({ weight: "20 %" });
    expect(t.rows).toHaveLength(24);
  });

  it("counts the assessments held per category and shows them against the planned number", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const planned = { ...store, settings: { ...store.settings, courses: { ...store.settings.courses, "AX23-D": { categories: { written: { plannedCount: 3 } } } } } };
    const t = buildTable(planned, await loadCourse(files, planned, "AX23-D"), new Map(), true);
    const written = t.columns.find((c) => c.id === "written")!;
    expect(written).toMatchObject({ held: 2, planned: { min: 3, max: 3 }, progress: "2 von 3" });
    expect(t.columns.find((c) => c.id === "assessment1")).toMatchObject({ planned: null, progress: null });
  });

  it("says plainly when more were written than planned, as a note and not as an error", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const planned = { ...store, settings: { ...store.settings, courses: { ...store.settings.courses, "AX23-D": { categories: { written: { plannedCount: 1 } } } } } };
    const written = buildTable(planned, await loadCourse(files, planned, "AX23-D"), new Map(), true).columns.find((c) => c.id === "written")!;
    expect(written).toMatchObject({ progress: "2 · geplant 1", progressNote: "1 Leistung mehr als geplant. Planung in den Fach-Einstellungen anpassen oder die Leistung über ihren Spaltenkopf löschen." });
  });

  it("sorts by last name when the key file has one, but shows 'Vorname Nachname'", async () => {
    const first = (await table("AX23-D")).rows.slice(0, 2).map((r) => r.studentId);
    const names = new Map([[first[0]!, "Anna Zander"], [first[1]!, "Ben Adler"]]);
    const sortKeys = new Map([[first[0]!, "Zander Anna"], [first[1]!, "Adler Ben"]]);
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const t = buildTable(store, await loadCourse(files, store, "AX23-D"), names, true, sortKeys);
    const shown = sortRows(t.rows.filter((r) => first.includes(r.studentId)), { column: "name", ascending: true }).map((r) => r.label);
    expect(shown).toEqual(["Ben Adler", "Anna Zander"]);
  });

  it("has one detail column per assessment held, by date, and an open one for each still planned", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const planned = { ...store, settings: { ...store.settings, courses: { ...store.settings.courses, "AX23-D": { categories: { written: { plannedCount: 3, plannedMax: 4 } } } } } };
    const t = buildTable(planned, await loadCourse(files, planned, "AX23-D"), new Map(), true);
    const written = t.columns.find((c) => c.id === "written")!;
    expect(written.progress).toBe("2 von 3–4");
    expect(written.details.map((d) => [d.label, d.date === null])).toEqual([["SL 1", false], ["SL 2", false], ["SL 3", true]]);
    expect(written.details[0]!.date! < written.details[1]!.date!).toBe(true);
    // Lesson participation has many dates and no detail columns.
    expect(t.columns.find((c) => c.id === "participation")!.details).toEqual([]);
    // Participation stands last, right before the grade.
    expect(t.columns.at(-1)!.id).toBe("participation");
    const first = written.details[0]!.key;
    expect(t.rows.some((r) => /^\d,\d\d$/.test(r.details.get(first) ?? ""))).toBe(true);
    expect(t.rows.every((r) => r.details.get(written.details[2]!.key) === "")).toBe(true);
  });

  it("names detail columns by the initials of the category", () => {
    expect(shortName("Schriftliche Leistung")).toBe("SL");
    expect(shortName("Teilleistung 1")).toBe("T1");
    expect(shortName("Klausuren")).toBe("K");
  });

  it("shows the planned numbers the teacher set and suggests none", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const none = buildTable(store, await loadCourse(files, store, "AX23-D"), new Map(), true);
    expect(none.columns.find((c) => c.id === "written")!.planned).toBeNull();
    const own = { ...store, settings: { ...store.settings, courses: { ...store.settings.courses, "AX23-D": { categories: { written: { plannedCount: 2, plannedMax: 3 }, assessment1: { plannedCount: 1, plannedMax: 2 } } } } } };
    const t = buildTable(own, await loadCourse(files, own, "AX23-D"), new Map(), true);
    expect(t.columns.find((c) => c.id === "written")).toMatchObject({ planned: { min: 2, max: 3 }, progress: "2 von 2–3" });
    expect(t.columns.find((c) => c.id === "assessment1")!.planned).toEqual({ min: 1, max: 2 });
  });

  it("shows the name from the key file, or the ID when names are hidden or unknown", async () => {
    const t = await table("AX23-D", new Map([["WD832", "Testperson 05"]]));
    expect(t.rows.find((r) => r.studentId === "WD832")?.label).toBe("Testperson 05");
    expect(t.rows.find((r) => r.studentId !== "WD832")?.label).toMatch(/^[A-Z]{2}\d{3}$/);
    const hidden = await table("AX23-D", new Map([["WD832", "Testperson 05"]]), false);
    expect(hidden.rows.find((r) => r.studentId === "WD832")?.label).toBe("WD832");
  });

  it("shows the previous term of every student, counted only where it is ticked, with the grade it would give", async () => {
    const t = await table("AX23-D");
    expect(t.previousTerm).toEqual({ weight: "20 %" });
    const withPrevious = t.rows.filter((r) => r.previousTerm !== null);
    expect(withPrevious.length).toBeGreaterThan(5);
    // Two students are ticked in the dummy store; for all others it is shown but does not count.
    expect(withPrevious.filter((r) => r.previousTerm!.counts)).toHaveLength(2);
    for (const r of withPrevious) {
      const p = r.previousTerm!;
      expect(p.isBetter).toBe(p.withGrade !== null && p.withoutGrade !== null && p.withGrade < p.withoutGrade);
      expect(p.counts ? p.withGrade : p.withoutGrade).toBe(r.final.suggested);
    }
  });

  it("has no previous-term column for a course without previous grades", async () => {
    expect((await table("BY25-M")).previousTerm).toBeNull();
  });

  it("shows a set category grade as written, 2,3 or 2, never as a fraction", () => {
    expect(formatSetGrade(Fraction.fromNumber(2.3))).toBe("2,3");
    expect(formatSetGrade(Fraction.of(2))).toBe("2");
  });

  it("marks the own final grade and keeps the suggestion", async () => {
    const row = (await table("AX23-D")).rows.find((r) => r.studentId === "WD832")!;
    expect(row.final).toMatchObject({ grade: 2, isManual: true });
    expect(row.final.suggested).not.toBeNull();
  });

  it("formats averages with a comma and empty cells with a dash", async () => {
    const t = await table("BY25-M");
    const late = t.rows.find((r) => r.final.grade === null)!;
    expect([...late.cells.values()].every((c) => c.text === "–")).toBe(true);
    expect(late.decimal).toBe("–");
    expect(late.hasNoEntries).toBe(true);
    expect(t.rows.filter((r) => r.hasNoEntries)).toHaveLength(1);
    const graded = t.rows.find((r) => r.final.grade !== null)!;
    expect(graded.decimal).toMatch(/^\d,\d$/);
  });

  it("shows no hint about missing performances when the switch is off, but keeps the other hints", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const build = (isRequired: boolean | undefined, weight?: number) => {
      const written = { ...(isRequired === undefined ? {} : { isRequired }), ...(weight === undefined ? {} : { weight }) };
      const own = { ...store, settings: { ...store.settings, courses: { ...store.settings.courses, "BY25-M": { categories: { written } } } } };
      return loadCourse(files, own, "BY25-M").then((data) => buildTable(own, data, new Map(), true));
    };
    const on = await build(true);
    const late = (t: typeof on) => t.rows.find((r) => r.final.grade === null)!;
    expect(late(on).hints.map((h) => h.code)).toContain("W02");
    expect(late(on).hasNoEntries).toBe(true);
    const off = await build(false);
    expect(late(off).hints).toEqual([]);
    expect(late(off).hasNoEntries).toBe(false);
    // The weights not adding up to 100 stay a hint: only missing performances are switched off.
    const sum = await build(false, 40);
    expect(late(sum).hints.map((h) => h.code)).toEqual(["W01"]);
  });

  it("sorts by name or by a grade column with empty values last", async () => {
    const t = await table("BY25-M");
    const byName = sortRows(t.rows, { column: "name", ascending: true }).map((r) => r.label);
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b, "de")));
    const byFinal = sortRows(t.rows, { column: "final", ascending: true });
    expect(byFinal.at(-1)!.final.grade).toBeNull();
    expect(byFinal[0]!.final.grade).toBe(Math.min(...t.rows.flatMap((r) => (r.final.grade === null ? [] : [r.final.grade]))));
  });
});

describe("plugin: course statistics", () => {
  it("averages every column over the students with a value", async () => {
    const t = await table("BY25-M");
    const graded = t.rows.filter((r) => r.final.grade !== null);
    const mean = graded.reduce((sum, r) => sum + r.final.grade!, 0) / graded.length;
    expect(t.averages.final).toBe(mean.toFixed(2).replace(".", ","));
    expect(t.averages.cells.get("written")).toMatch(/^\d,\d\d$/);
  });
  it("counts the final grades 1 to 6", async () => {
    const t = await table("BY25-M");
    expect(t.distribution.reduce((a, b) => a + b, 0)).toBe(19);
    expect(t.distribution).toHaveLength(6);
  });
});

describe("plugin: participation over time", () => {
  it("lists graded lessons by date with the running mean, without status entries", async () => {
    const entries = [
      { id: "e1", studentId: "KX482", courseId: "C", categoryId: "participation", scale: "grade" as const, value: 3, date: "2026-12-02" },
      { id: "e2", studentId: "KX482", courseId: "C", categoryId: "participation", scale: "grade" as const, value: 1, date: "2026-12-01" },
      { id: "e3", studentId: "KX482", courseId: "C", categoryId: "participation", scale: "grade" as const, status: "excused" as const, date: "2026-12-03" },
      { id: "e4", studentId: "AB123", courseId: "C", categoryId: "participation", scale: "grade" as const, value: 6, date: "2026-12-01" },
    ];
    expect(participationTrend(entries, "KX482", "C", "participation")).toEqual([
      { date: "2026-12-01", grade: 1, mean: 1 },
      { date: "2026-12-02", grade: 3, mean: 2 },
    ]);
  });
});

describe("plugin: table of a Q1 course in points (Anlage D)", () => {
  it("knows the points scale, names Klausuren and counts the final points 15 to 0", async () => {
    const t = await table("CZ24-IF");
    expect(t.scale.unit).toBe("points");
    expect(t.columns[0]!.name).toBe("Klausuren");
    expect(t.distribution).toHaveLength(16);
    expect(t.distribution.reduce((a, b) => a + b, 0)).toBe(t.rows.filter((r) => r.final.grade !== null).length);
    // Index 0 counts 15 points, the last index 0 points.
    const fifteen = t.rows.filter((r) => r.final.grade === 15).length;
    expect(t.distribution[0]).toBe(fifteen);
    expect(t.rows.every((r) => r.final.grade === null || (r.final.grade >= 0 && r.final.grade <= 15))).toBe(true);
  });
});

describe("plugin: table of a course that calculates in percent (IHK)", () => {
  async function percentTable(keyId = "ihk") {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const courses = { ...store.courses, courses: store.courses.courses.map((c) => (c.id === "AX23-D" ? { ...c, gradeKeyId: keyId } : c)) };
    const own = { ...store, courses };
    return buildTable(own, await loadCourse(files, own, "AX23-D"), new Map(), true);
  }

  it("shows the areas in percent, the grade-based ones as grade and percent, the total in percent and the final grade as a grade", async () => {
    const t = await percentTable();
    expect(t.basis).toBe("percent");
    const row = t.rows.find((r) => r.cells.get("written")!.sortValue !== null && r.cells.get("participation")!.sortValue !== null)!;
    expect(row.cells.get("written")!.text).toMatch(/^\d \(\d{1,3}(,\d)? %\)$/);
    expect(row.cells.get("participation")!.text).toMatch(/^\d,\d \(\d{1,3} %\)$/);
    expect(row.decimal).toMatch(/^\d{1,3}(,\d)? %$/);
    expect(Number.isInteger(row.final.grade)).toBe(true);
    expect(row.cells.get("participation")!.sortValue).toBeGreaterThan(0);
    expect(t.averages.decimal).toMatch(/ %$/);
    expect(t.averages.cells.get("written")).toMatch(/ %$/);
    expect(t.averages.final).toMatch(/^\d,\d\d$/);
  });

  it("is unchanged for a key that calculates with grades", async () => {
    const t = await percentTable("anlage-b-c");
    expect(t.basis).toBe("grades");
    const row = t.rows.find((r) => r.cells.get("participation")!.sortValue !== null)!;
    expect(row.cells.get("participation")!.text).toMatch(/^\d,\d\d$/);
    expect(row.decimal).not.toContain("%");
  });
});
