import { describe, expect, it } from "vitest";
import { ALL_SHEET_CONTENTS, buildDataSheet, dataSheetFileName, DEFAULT_SHEET_CONTENTS, type DataSheetOptions } from "../../plugin/src/data-sheet.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { buildTable } from "../../plugin/src/table-model.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const options: DataSheetOptions = { teacher: "Lehrkraft Beispiel", exportDate: "2027-01-29", contents: DEFAULT_SHEET_CONTENTS, courseAverage: "2,97" };

async function sheetFor(studentId: string, extra: Partial<DataSheetOptions> = {}) {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, "AX23-D");
  const names = new Map([[studentId, "Testperson Beispiel"]]);
  const table = buildTable(store, data, names, true);
  const row = table.rows.find((r) => r.studentId === studentId)!;
  return { sheet: buildDataSheet(store, data, row, { ...options, ...extra }), data, row };
}

describe("plugin: data sheet of one student", () => {
  it("names student, class, subject, term, teacher and the export date", async () => {
    const { sheet } = await sheetFor("GV390");
    expect(sheet).toMatchObject({
      name: "Testperson Beispiel",
      studentId: "GV390",
      className: "AX23",
      subject: "D",
      term: "1. Halbjahr 2026/27",
      teacher: "Lehrkraft Beispiel",
      exportDate: "29.01.2027",
    });
  });

  it("gives the final grade with the same derivation as the side panel", async () => {
    const { sheet, row } = await sheetFor("GV390");
    expect(sheet.final.grade).toBe(row.final.grade === null ? "–" : String(row.final.grade));
    expect(sheet.final.decimal).toBe(row.decimal);
    expect(sheet.categories.map((c) => c.name)).toEqual(["Schriftliche Leistung", "Mitarbeit", "Teilleistung 1 (Präsentation)", "Teilleistung 2 (Projekt)"]);
    expect(sheet.categories.every((c) => c.share.endsWith("%") || c.share === "zählt nicht")).toBe(true);
    expect(sheet.lines.at(-1)?.label).toBe("Endnote");
  });

  it("writes the final grade out in words", async () => {
    const { sheet, row } = await sheetFor("GV390");
    const words = ["sehr gut", "gut", "befriedigend", "ausreichend", "mangelhaft", "ungenügend"];
    expect(sheet.final.label).toBe(words[row.final.grade! - 1]);
  });

  it("lists every written test and assessment under its area, but participation only as its mean", async () => {
    const { sheet, data } = await sheetFor("GV390");
    const own = (id: string) => data.entries.entries.filter((e) => e.studentId === "GV390" && e.categoryId === id);
    const area = (name: string) => sheet.categories.find((c) => c.name === name)!;
    expect(area("Mitarbeit").items).toEqual([]);
    expect(area("Mitarbeit").mean).toMatch(/^\d,\d\d$/);
    expect(area("Schriftliche Leistung").items).toHaveLength(own("written").length);
    expect(area("Schriftliche Leistung").items[0]).toMatchObject({ date: expect.stringMatching(/^\d{2}\.\d{2}\.\d{4}$/), result: expect.stringMatching(/→ \d$/) });
  });

  it("lists every entry by date, lesson marks included (table of all assessments back)", async () => {
    const { sheet, data } = await sheetFor("GV390");
    const own = data.entries.entries.filter((e) => e.studentId === "GV390" && e.courseId === "AX23-D");
    expect(sheet.entries).toHaveLength(own.length);
    expect(sheet.entries.some((e) => e.categoryId === "participation")).toBe(true);
    const dates = sheet.entries.map((e) => e.isoDate);
    expect(dates).toEqual([...dates].sort());
    expect(sheet.entries.some((e) => / → \d$/.test(e.result) || /^\d$/.test(e.result) || e.result.length > 0)).toBe(true);
  });

  it("has the participation trend with points from 1 to 6 and a running mean", async () => {
    const { sheet } = await sheetFor("GV390");
    expect(sheet.participation!.points.length).toBeGreaterThan(0);
    for (const p of sheet.participation!.points) {
      expect(p.grade).toBeGreaterThanOrEqual(1);
      expect(p.grade).toBeLessThanOrEqual(6);
    }
    expect(sheet.participation!.summary).toMatch(/^\d+ Stunden bewertet/);
    expect(sheet.participation!.from).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
    expect(sheet.participation!.to >= sheet.participation!.from || sheet.participation!.to.slice(6) > sheet.participation!.from.slice(6)).toBe(true);
  });

  it("says whether the previous term counts: with share when ticked, otherwise as not included", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const data = await loadCourse(files, store, "AX23-D");
    const rows = buildTable(store, data, new Map(), true).rows.filter((r) => r.previousTerm !== null);
    const ticked = rows.find((r) => r.previousTerm!.counts)!;
    const unticked = rows.find((r) => !r.previousTerm!.isTicked)!;
    const labels = (row: (typeof rows)[number]) => buildDataSheet(store, data, row, options).lines.map((l) => l.label).join(" | ");
    expect(labels(ticked)).toContain(`mit Vorhalbjahr (Note ${ticked.previousTerm!.grade}, 20 %)`);
    expect(labels(unticked)).toContain(`Vorhalbjahr (Note ${unticked.previousTerm!.grade}) nicht einbezogen`);
  });

  it("leaves remarks out unless asked", async () => {
    expect((await sheetFor("GV390")).sheet.remarks).toEqual([]);
    const withRemarks = (await sheetFor("GV390", { contents: { ...DEFAULT_SHEET_CONTENTS, remarks: true } })).sheet;
    expect(withRemarks.remarks.length).toBeGreaterThan(0);
  });

  it("keeps today's sheet by default: assessments, trend and calculation, no remarks, no course average", () => {
    expect(DEFAULT_SHEET_CONTENTS).toEqual({ assessments: true, participationTrend: true, calculation: true, remarks: false, courseAverage: false });
  });

  it("leaves out what is not chosen, the final grade always stays", async () => {
    const none = { assessments: false, participationTrend: false, calculation: false, remarks: false, courseAverage: false };
    const { sheet } = await sheetFor("GV390", { contents: none });
    expect(sheet.entries).toEqual([]);
    expect(sheet.categories.every((c) => c.items.length === 0)).toBe(true);
    expect(sheet.participation).toBeNull();
    expect(sheet.lines.map((l) => l.label)).toEqual(["Endnote"]);
    expect(sheet.final.grade).not.toBe("");
  });

  it("adds the course average only when chosen", async () => {
    const without = (await sheetFor("GV390")).sheet;
    expect(without.lines.some((l) => l.label === "Kursschnitt")).toBe(false);
    const all = (await sheetFor("GV390", { contents: ALL_SHEET_CONTENTS })).sheet;
    expect(all.lines.find((l) => l.label === "Kursschnitt")?.value).toBe("2,97");
    expect(all.lines.at(-1)?.label).toBe("Endnote");
  });
});

describe("plugin: data sheet file names", () => {
  it("are safe for every file system and say course and term", () => {
    expect(dataSheetFileName("AX23", "D", "2026/27-1", "Anna Müller-Lüdenscheidt")).toBe("Benotung AX23 D 2026-27-1 Anna Müller-Lüdenscheidt.pdf");
    expect(dataSheetFileName("AX23", "E", "2026/27-1", null)).toBe("Benotungen AX23 E 2026-27-1.pdf");
    expect(dataSheetFileName("AX23", "D", "2026/27-1", "a/b:c*?")).toBe("Benotung AX23 D 2026-27-1 a-b-c--.pdf");
  });
});

describe("plugin: Benotung of a Q1 course in points", () => {
  async function pointsSheet() {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const data = await loadCourse(files, store, "CZ24-IF");
    const table = buildTable(store, data, new Map(), true);
    const row = table.rows.find((r) => r.final.grade !== null)!;
    return { sheet: buildDataSheet(store, data, row, options), row };
  }
  it("names the average a point average and gives the points in words", async () => {
    const { sheet, row } = await pointsSheet();
    expect(sheet.unit).toBe("points");
    expect(sheet.final.decimalLabel).toBe("Punktedurchschnitt");
    expect(sheet.final.grade).toBe(String(row.final.grade));
    expect(sheet.final.label).toMatch(/^(sehr gut|gut|befriedigend|ausreichend|mangelhaft|ungenügend)( plus| minus)?$/);
    expect(sheet.lines.find((l) => l.label.startsWith("Punktedurchschnitt"))).toBeDefined();
  });
  it("shows a lesson or assessment grade with the points it gives, and explains the conversion", async () => {
    const { sheet } = await pointsSheet();
    const graded = sheet.entries.filter((e) => e.categoryId !== "written" && /→/.test(e.result));
    expect(graded.length).toBeGreaterThan(0);
    expect(graded.every((e) => /^[1-6] → \d{1,2}(,5)? P\.$/.test(e.result))).toBe(true);
    expect(sheet.note).toMatch(/17 − 3/);
  });
  it("a course with grades keeps its labels and has no note", async () => {
    const { sheet } = await sheetFor("GV390");
    expect([sheet.unit, sheet.final.decimalLabel, sheet.note]).toEqual(["grade", "Dezimalnote", null]);
  });
});

describe("plugin: data sheet of a subject that calculates in percent", () => {
  async function percentSheet(studentId: string) {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const own = { ...store, courses: { ...store.courses, courses: store.courses.courses.map((c) => (c.id === "AX23-D" ? { ...c, gradeKeyId: "ihk" } : c)) } };
    const data = await loadCourse(files, own, "AX23-D");
    const table = buildTable(own, data, new Map(), true);
    const row = table.rows.find((r) => r.studentId === studentId)!;
    return { sheet: buildDataSheet(own, data, row, options), table };
  }

  it("shows the areas and the total in percent, labels them so and keeps the final grade a grade", async () => {
    const { sheet, table } = await percentSheet("GV390");
    expect(sheet.final.decimalLabel).toBe("Gesamt in Prozent");
    expect(sheet.final.decimal).toMatch(/ %$/);
    expect(sheet.categories.find((c) => c.id === "participation")!.mean).toMatch(/^\d,\d \(\d{1,3}(,\d)? %\)$/);
    expect(sheet.lines[0]!.label).toBe("Gewichteter Schnitt aller Bereiche in Prozent");
    expect(sheet.lines[0]!.value).toMatch(/ %$/);
    expect(sheet.lines.find((l) => l.label === "Gesamt in Prozent → Vorschlag")?.value).toMatch(/ % → \d$/);
    expect(table.basis).toBe("percent");
    expect(sheet.steps.some((s) => s.includes("in Prozent"))).toBe(true);
  });
});
