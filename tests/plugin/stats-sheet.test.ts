import { describe, expect, it } from "vitest";
import { PARTICIPATION } from "../../plugin/src/grade-book.js";
import { buildStatsSheet, type StatsSheet } from "../../plugin/src/stats-sheet.js";
import { layoutStatsSheet, statsSheetHtml } from "../../plugin/src/stats-sheet-html.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { buildTable, type Table } from "../../plugin/src/table-model.js";
import { buildStatistics } from "../../plugin/src/statistics.js";
import { inLanguage } from "../../src/core/index.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const header = { className: "AX23", subject: "D", term: "2026/27-1", teacher: "Lehrkraft Beispiel", exportDate: "2027-01-29", closed: false };

async function tableOf(courseId: string): Promise<Table> {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, courseId);
  const names = new Map(data.result.students.map((s, i) => [s.studentId, `Testperson ${String(i + 1).padStart(2, "0")}`]));
  return buildTable(store, data, names, true);
}
const sheetOf = async (courseId: string, extra: Partial<typeof header> = {}) => buildStatsSheet(await tableOf(courseId), PARTICIPATION, { ...header, ...extra });

/** A sheet without a store, to try sizes the dummy data does not have. */
function synthetic(o: { areas?: number; assessments?: number; lessons?: number; unit?: "grade" | "points"; longNames?: boolean }): StatsSheet {
  const points = o.unit === "points";
  const marks = points ? Array.from({ length: 16 }, (_, i) => 15 - i) : [1, 2, 3, 4, 5, 6];
  const counts = (seed: number) => marks.map((_, i) => (i * 3 + seed) % 7);
  return {
    className: "AX23",
    subject: "D",
    term: "1. Halbjahr 2026/27",
    teacher: "Lehrkraft Beispiel",
    asOf: "29.01.2027",
    unit: o.unit ?? "grade",
    best: points ? 15 : 1,
    worst: points ? 0 : 6,
    people: 24,
    decimalAverage: "3,07",
    finalAverage: "2,92",
    empty: false,
    marks: marks.map(String),
    finals: counts(1),
    categories: Array.from({ length: o.areas ?? 4 }, (_, i) => ({ name: o.longNames ? `Bereich ${i + 1} mit einem wirklich sehr langen Namen (Zusatz)` : `Bereich ${i + 1}`, mean: 2 + i / 4, text: `${2 + i / 4},00` })),
    participation: Array.from({ length: o.lessons ?? 8 }, (_, i) => ({ date: `${String((i % 28) + 1).padStart(2, "0")}.10.`, mean: 2 + (i % 4) / 4, text: `${2 + (i % 4) / 4}`.replace(".", ",") })),
    assessments: Array.from({ length: o.assessments ?? 5 }, (_, i) => ({ title: o.longNames ? `Klassenarbeit mit einem sehr langen Titel und noch mehr Zusatz ${i + 1} · 12.10.` : `Klassenarbeit ${i + 1} · 12.10.`, sub: "Schnitt 3,10 · 24 Noten", counts: counts(i), total: 24 })),
  };
}
const pagesOf = (html: string) => html.match(/<article class="page/g)?.length ?? 0;
const cellsOf = (html: string) => html.match(/<section class="cell/g)?.length ?? 0;

describe("plugin: evaluation sheet, content from the table", () => {
  it("has class, subject, term, teacher, date and the key figures of the table", async () => {
    const table = await tableOf("AX23-D");
    const sheet = buildStatsSheet(table, PARTICIPATION, header);
    expect(sheet).toMatchObject({ className: "AX23", subject: "D", term: "1. Halbjahr 2026/27", teacher: "Lehrkraft Beispiel", asOf: "29.01.2027", unit: "grade", people: table.rows.length });
    expect(sheet.decimalAverage).toBe(table.averages.decimal);
    expect(sheet.finalAverage).toBe(table.averages.final);
  });

  it("takes the charts from the same numbers as the view", async () => {
    const table = await tableOf("AX23-D");
    const stats = buildStatistics(table, PARTICIPATION);
    const sheet = buildStatsSheet(table, PARTICIPATION, header);
    expect(sheet.finals).toEqual(stats.finals);
    expect(sheet.marks).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(sheet.categories.map((c) => c.mean)).toEqual(stats.categories.map((c) => c.mean));
    expect(sheet.participation).toHaveLength(stats.participation.length);
    expect(sheet.assessments).toHaveLength(stats.assessments.length);
    expect(sheet.assessments.map((a) => a.counts)).toEqual(stats.assessments.map((a) => a.counts));
    expect(sheet.empty).toBe(false);
  });

  it("knows points 15 to 0 in Q1/Q2 and the points average", async () => {
    const sheet = await sheetOf("CZ24-IF", { className: "CZ24", subject: "IF" });
    expect(sheet.unit).toBe("points");
    expect(sheet.marks).toEqual(Array.from({ length: 16 }, (_, i) => String(15 - i)));
    expect(sheet.best).toBe(15);
    expect(sheet.worst).toBe(0);
    const html = statsSheetHtml(sheet, "de");
    expect(html).toContain("Punktedurchschnitt");
    expect(html).toContain("Notenpunkte 15 (beste) bis 0");
    expect(html).toContain("Mitarbeit in Noten 1 bis 6");
  });

  it("has neither names nor codes on the sheet", async () => {
    const table = await tableOf("AX23-D");
    const html = statsSheetHtml(buildStatsSheet(table, PARTICIPATION, header), "de");
    for (const row of table.rows) {
      expect(html).not.toContain(row.label);
      expect(html).not.toContain(row.studentId);
    }
  });

  it("copes with a course without any grade: key figures, a sentence, no charts", async () => {
    const sheet = await sheetOf("AX23-D-26-27-2", { term: "2026/27-2" });
    expect(sheet.empty).toBe(true);
    const html = statsSheetHtml(sheet, "de");
    expect(html).toContain("Noch keine Noten in diesem Kurs vorhanden.");
    expect(html).not.toContain("<svg");
    expect(pagesOf(html)).toBe(1);
  });
});

describe("plugin: evaluation sheet, page", () => {
  it("is one A4 landscape page with head, key figures, the four charts and the foot", async () => {
    const html = statsSheetHtml(await sheetOf("AX23-D"), "de");
    expect(html).toContain("size: A4 landscape");
    expect(pagesOf(html)).toBe(1);
    expect(html).toContain("<h1>Auswertung</h1>");
    for (const title of ["Endnoten", "Kursschnitt je Bereich", "Mitarbeit im Kurs", "Verteilung je Leistung"]) expect(html).toContain(title);
    expect(html).toContain("Personen");
    expect(html).toContain("Dezimalnoten Ø");
    expect(html).toContain("Endnoten Ø");
    expect(html).toContain("Noten 1 (beste) bis 6");
    expect(html).not.toContain("Seite 1 von");
  });

  it("writes the values at the charts: every count, every area average, the participation means", async () => {
    const sheet = await sheetOf("AX23-D");
    const html = statsSheetHtml(sheet, "de");
    for (const n of new Set(sheet.finals.filter((c) => c > 0))) expect(html).toContain(`>${n}</text>`);
    for (const c of sheet.categories) if (c.mean !== null) expect(html).toContain(c.text);
    for (const p of sheet.participation) expect(html).toContain(p.text);
    for (const a of sheet.assessments) expect(html).toContain(a.sub);
  });

  it("uses only greys, so it prints well in black and white", async () => {
    const html = statsSheetHtml(await sheetOf("AX23-D"), "de");
    const colours = [...html.matchAll(/(?:#|fill="#|stroke="#)([0-9a-f]{3}|[0-9a-f]{6})\b/gi)].map((m) => m[1]!);
    expect(colours.length).toBeGreaterThan(0);
    for (const hex of colours) {
      const parts = hex.length === 3 ? [...hex].map((c) => c + c) : (hex.match(/../g) ?? []);
      expect(new Set(parts.map((p) => p.toLowerCase())).size).toBe(1);
    }
    expect(html).not.toMatch(/rgb\(|hsl\(|var\(--/);
  });

  it("puts many assessments on further pages instead of shrinking, with head and page numbers repeated", () => {
    const sheet = synthetic({ assessments: 40 });
    const html = statsSheetHtml(sheet, "de");
    const layout = layoutStatsSheet(sheet);
    expect(layout.cells.reduce((a, b) => a + b, 0)).toBe(40);
    expect(layout.cells.length).toBeGreaterThan(1);
    expect(pagesOf(html)).toBe(layout.cells.length);
    expect(cellsOf(html)).toBe(40);
    expect(html.match(/<h1>Auswertung<\/h1>/g)).toHaveLength(layout.cells.length);
    expect(html).toContain(`Seite 1 von ${layout.cells.length}`);
    expect(html).toContain(`Seite ${layout.cells.length} von ${layout.cells.length}`);
    // The key figures and the three charts of the course stay on the first page only.
    expect(html.match(/Kursschnitt je Bereich/g)).toHaveLength(1);
    // The small capitals of the field names in the head are as in the grade overview; everything else is at least 7.5 pt.
    const rules = html.slice(html.indexOf("<style>"), html.indexOf("</style>")).split("}");
    const fonts = rules.filter((r) => !r.includes(".label")).flatMap((r) => [...r.matchAll(/font-size:\s*([\d.]+)pt/g)].map((m) => Number(m[1])));
    expect(Math.min(...fonts)).toBeGreaterThanOrEqual(7.5);
  });

  it("never lets a page grow beyond A4 for any number of areas, lessons and assessments", () => {
    for (const areas of [1, 4, 9, 14]) for (const assessments of [0, 1, 8, 9, 25, 70]) for (const lessons of [0, 1, 7, 40]) for (const unit of ["grade", "points"] as const) {
      const sheet = synthetic({ areas, assessments, lessons, unit, longNames: areas === 4 || areas === 9 });
      const layout = layoutStatsSheet(sheet);
      for (const used of layout.pageHeightsMm) expect(used).toBeLessThanOrEqual(190);
      expect(layout.cells.reduce((a, b) => a + b, 0)).toBe(assessments);
      expect(pagesOf(statsSheetHtml(sheet, "de"))).toBe(layout.cells.length);
    }
  });

  it("writes the sizes of text in the charts no smaller than 7.5 pt (2.65 mm)", () => {
    const html = statsSheetHtml(synthetic({ assessments: 10, unit: "points" }), "de");
    const sizes = [...html.matchAll(/<text [^>]*font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(2.65);
  });

  it("labels every point of a short participation line and only the extremes of a long one", () => {
    const few = statsSheetHtml(synthetic({ lessons: 6, assessments: 0 }), "de");
    const many = statsSheetHtml(synthetic({ lessons: 40, assessments: 0 }), "de");
    const labels = (html: string) => (html.match(/class="pv"/g) ?? []).length;
    expect(labels(few)).toBe(6);
    expect(labels(many)).toBeLessThan(40);
    expect(labels(many)).toBeGreaterThanOrEqual(2);
  });

  it("escapes every value", () => {
    const sheet = synthetic({ assessments: 1 });
    sheet.teacher = "<b>Lehrkraft</b>";
    sheet.categories[0]!.name = '<script>alert("x")</script>';
    sheet.assessments[0]!.title = "<i>x</i>";
    const html = statsSheetHtml(sheet, "de");
    expect(html).not.toContain("<b>Lehrkraft");
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<i>x</i>");
  });

  it("is deterministic", () => {
    const sheet = synthetic({ assessments: 20 });
    expect(statsSheetHtml(sheet, "de")).toBe(statsSheetHtml(sheet, "de"));
  });

  it("speaks English in the English interface", async () => {
    const table = await tableOf("AX23-D");
    const html = inLanguage("en", () => statsSheetHtml(buildStatsSheet(table, PARTICIPATION, header), "en"));
    expect(html).toContain("<h1>Evaluation</h1>");
    expect(html).toContain("Grades 1 (best) to 6");
    expect(html).not.toContain("Auswertung");
  });
});
