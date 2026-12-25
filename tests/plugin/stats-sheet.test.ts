import { describe, expect, it } from "vitest";
import { PARTICIPATION } from "../../plugin/src/grade-book.js";
import { buildStatsSheet, type StatsSheet } from "../../plugin/src/stats-sheet.js";
import { layoutStatsSheet, planParticipationLabels, SPACING, statsSheetHtml } from "../../plugin/src/stats-sheet-html.js";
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
    decimalUnit: o.unit ?? "grade",
    categoryAxis: { origin: o.unit === "points" ? 15 : 1, end: o.unit === "points" ? 0 : 6, unit: o.unit ?? "grade", ticks: [] },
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
    expect(html).toContain("<h1>Statistics</h1>");
    expect(html).toContain("Grades 1 (best) to 6");
    expect(html).not.toContain("Auswertung");
  });
});

const labelBoxes = (html: string) => [...html.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*class="pv"[^>]*>([^<]*)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), text: m[3]!, w: m[3]!.length * 0.55 * 2.65 }));
const dotsOf = (html: string) => [...html.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="0.9"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
const overlap = (a: { x: number; y: number; w: number }, b: { x: number; y: number; w: number }) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < 2.65;

describe("plugin: evaluation sheet, participation line", () => {
  it("keeps the first point away from the axis and writes low points below and the others above their point", () => {
    const sheet = synthetic({ lessons: 7, assessments: 0 });
    sheet.participation = [2.82, 3.23, 2.74, 2.86, 3.0, 4.0, 3.14].map((m) => ({ date: "02.11.", mean: m, text: String(m.toFixed(2)).replace(".", ",") }));
    const html = statsSheetHtml(sheet, "de");
    const dots = dotsOf(html);
    expect(dots[0]!.x).toBeGreaterThanOrEqual(12 + 4);
    const labels = labelBoxes(html);
    expect(labels).toHaveLength(7);
    labels.forEach((l, i) => {
      const lowPoint = (i === 0 || sheet.participation[i]!.mean >= sheet.participation[i - 1]!.mean) && (i === 6 || sheet.participation[i]!.mean >= sheet.participation[i + 1]!.mean);
      if (lowPoint && i > 0 && i < 6) expect(l.y).toBeGreaterThan(dots[i]!.y);
      else if (!lowPoint) expect(l.y).toBeLessThan(dots[i]!.y);
    });
    // The worst value is a low point: its label sits under it.
    expect(labels[5]!.y).toBeGreaterThan(dots[5]!.y);
  });

  it("gives every value label a white outline so the line and the grid never show through", () => {
    const html = statsSheetHtml(synthetic({ lessons: 6, assessments: 0 }), "de");
    expect(html).toMatch(/class="pv"[^>]*stroke="#fff"/);
  });

  it("labels as many values as fit without touching, never fewer than first, last, best and worst", () => {
    for (const n of [1, 2, 3, 7, 12, 20, 30, 40]) {
      const sheet = synthetic({ lessons: n, assessments: 0 });
      sheet.participation = sheet.participation.map((p, i) => { const mean = 1.5 + ((i * 7) % 11) / 3; return { ...p, mean, text: mean.toFixed(2).replace(".", ",") }; });
      const html = statsSheetHtml(sheet, "de");
      const labels = labelBoxes(html);
      const means = sheet.participation.map((p) => p.mean);
      for (const index of new Set([0, n - 1, means.indexOf(Math.min(...means)), means.indexOf(Math.max(...means))])) expect(labels.map((l) => l.text)).toContain(sheet.participation[index]!.text);
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) expect(overlap(labels[i]!, labels[j]!), `${n} lessons: ${labels[i]!.text} / ${labels[j]!.text}`).toBe(false);
      // Not on the axis numbers at the left of the plot.
      for (const l of labels) expect(l.x - l.w / 2).toBeGreaterThanOrEqual(12);
    }
  });

  it("keeps the optional labels off the line itself", () => {
    for (const n of [12, 20, 40]) {
      const sheet = synthetic({ lessons: n, assessments: 0 });
      let seed = n;
      sheet.participation = sheet.participation.map((p) => { seed = (seed * 9301 + 49297) % 233280; const mean = Math.round((2 + (seed / 233280) * 2.2) * 100) / 100; return { ...p, mean, text: mean.toFixed(2).replace(".", ",") }; });
      const html = statsSheetHtml(sheet, "de");
      const dots = dotsOf(html);
      const means = sheet.participation.map((p) => p.mean);
      const must = new Set([sheet.participation[0]!.text, sheet.participation[n - 1]!.text, sheet.participation[means.indexOf(Math.min(...means))]!.text, sheet.participation[means.indexOf(Math.max(...means))]!.text]);
      const crossing = labelBoxes(html).filter((l) => {
        if (must.has(l.text)) return false;
        const dot = dots.reduce((best, d) => (Math.abs(d.x - l.x) < Math.abs(best.x - l.x) ? d : best));
        const y0 = l.y > dot.y ? l.y - 2.1 : l.y - 2.65;
        const y1 = y0 + (l.y > dot.y ? 2.1 : 2.65);
        for (let j = 0; j < dots.length - 1; j++) for (let t = 0; t <= 1; t += 0.02) {
          const px = dots[j]!.x + (dots[j + 1]!.x - dots[j]!.x) * t;
          const py = dots[j]!.y + (dots[j + 1]!.y - dots[j]!.y) * t;
          if (px > l.x - l.w / 2 && px < l.x + l.w / 2 && py > y0 && py < y1) return true;
        }
        return false;
      });
      expect(crossing.map((c) => c.text), `${n} lessons`).toEqual([]);
    }
  });

  it("plans the labels from the positions: mandatory ones first, the rest only where there is room", () => {
    const xs = Array.from({ length: 30 }, (_, i) => 17 + i * 2);
    const means = xs.map((_, i) => 2 + ((i * 5) % 9) / 3);
    const plan = planParticipationLabels(xs.map((x, i) => ({ x, y: 10 + means[i]! * 8, mean: means[i]!, text: means[i]!.toFixed(2) })));
    const indices = plan.map((p) => p.index);
    for (const index of [0, 29, means.indexOf(Math.min(...means)), means.indexOf(Math.max(...means))]) expect(indices).toContain(index);
    expect(plan.length).toBeLessThan(30);
    expect(plan.find((p) => p.index === means.indexOf(Math.min(...means)))!.side).toBe("above");
    expect(plan.find((p) => p.index === means.indexOf(Math.max(...means)))!.side).toBe("below");
  });

  it("says in the title that the line is in grades 1 to 6 when the course is graded in points", () => {
    const grade = statsSheetHtml(synthetic({ lessons: 7, assessments: 0 }), "de");
    expect(grade).toContain("<h2>Mitarbeit im Kurs · 7 Stunden</h2>");
    const points = statsSheetHtml(synthetic({ lessons: 7, assessments: 0, unit: "points" }), "de");
    expect(points).toContain("<h2>Mitarbeit im Kurs (Noten 1 bis 6) · 7 Stunden</h2>");
    const en = inLanguage("en", () => statsSheetHtml(synthetic({ lessons: 7, assessments: 0, unit: "points" }), "en"));
    expect(en).toContain("<h2>Participation (grades 1 to 6) · 7 lessons</h2>");
  });
});

describe("plugin: evaluation sheet, spacing and use of the page", () => {
  it("keeps the agreed distances", () => {
    expect(SPACING.kpiGapMm).toBeGreaterThanOrEqual(5);
    expect(SPACING.titleGapMm).toBeGreaterThanOrEqual(5);
    expect(SPACING.sectionGapMm).toBeGreaterThanOrEqual(6);
    expect(SPACING.headingGapMm).toBeGreaterThanOrEqual(3);
    expect(SPACING.cellTextGapMm).toBeGreaterThanOrEqual(2);
    const html = statsSheetHtml(synthetic({ assessments: 4 }), "de");
    expect(html).toContain(`.top { margin-top: ${SPACING.kpiGapMm}mm`);
    expect(html).toContain(`.panel h2 { margin-bottom: ${SPACING.titleGapMm}mm`);
    expect(html).toContain(`h3 { margin-top: ${SPACING.sectionGapMm}mm; margin-bottom: ${SPACING.headingGapMm}mm`);
    expect(html).toContain(`.cell svg { margin-top: ${SPACING.cellTextGapMm}mm`);
  });

  it("fills a sheet with few assessments calmly instead of leaving a third empty", () => {
    for (const assessments of [1, 4]) for (const unit of ["grade", "points"] as const) {
      const layout = layoutStatsSheet(synthetic({ assessments, unit }));
      expect(layout.pageHeightsMm[0]!, `${assessments} ${unit}`).toBeGreaterThanOrEqual(0.88 * 190);
      expect(layout.pageHeightsMm[0]!).toBeLessThanOrEqual(190);
    }
  });

  it("still fits when the content is tall: more rows, long names", () => {
    for (const assessments of [5, 9, 13]) {
      const layout = layoutStatsSheet(synthetic({ assessments, longNames: true }));
      for (const used of layout.pageHeightsMm) expect(used).toBeLessThanOrEqual(190);
    }
  });

  it("starts the next page without a second line under the head", () => {
    const html = statsSheetHtml(synthetic({ assessments: 40 }), "de");
    const pages = html.split('<article class="page">').slice(1);
    expect(pages[0]).toMatch(/<h3>Verteilung je Leistung<\/h3>/);
    for (const later of pages.slice(1)) expect(later).toMatch(/<h3 class="cont">Verteilung je Leistung<\/h3>/);
    expect(html).toMatch(/h3\.cont \{[^}]*margin-top: 0[^}]*border-top: 0/);
  });

  it("puts the baselines of all charts of a page at the same height", () => {
    const sheet = synthetic({ assessments: 12, longNames: true });
    sheet.assessments[1]!.title = "Teilleistung 1 (Präsentation) mit einem langen Zusatz für zwei Zeilen · 23.11.";
    const html = statsSheetHtml(sheet, "de");
    const heights = [...html.matchAll(/<section class="cell">.*?<svg [^>]*height="([\d.]+)mm"/gs)].map((m) => m[1]);
    expect(heights).toHaveLength(12);
    expect(new Set(heights).size).toBe(1);
    const text = [...html.matchAll(/<div class="ctext" style="height:([\d.]+)mm"/g)].map((m) => m[1]);
    expect(new Set(text).size).toBe(1);
  });

  it("scales the bars of one sheet by the same measure: equal counts are equally tall", () => {
    const sheet = synthetic({ assessments: 2 });
    sheet.assessments[0]!.counts = [8, 4, 0, 0, 0, 0];
    sheet.assessments[1]!.counts = [4, 2, 0, 0, 0, 0];
    const html = statsSheetHtml(sheet, "de");
    const cells = html.split('<section class="cell">').slice(1);
    const rects = (cell: string) => [...cell.matchAll(/<rect [^>]*height="([\d.]+)"/g)].map((m) => Number(m[1]));
    const [a, b] = [rects(cells[0]!), rects(cells[1]!)];
    expect(a[0]!).toBeCloseTo(2 * b[0]!, 1);
    expect(a[1]!).toBeCloseTo(b[0]!, 1);
    expect(b[1]!).toBeCloseTo(a[1]! / 2, 1);
  });
});

async function percentTableOf(): Promise<Table> {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const own = { ...store, courses: { ...store.courses, courses: store.courses.courses.map((c) => (c.id === "AX23-D" ? { ...c, gradeKeyId: "ihk" } : c)) } };
  return buildTable(own, await loadCourse(files, own, "AX23-D"), new Map(), true);
}

describe("plugin: evaluation sheet of a subject that calculates in percent", () => {
  it("names the average as total and draws the areas on an axis from 0 to 100 %, a higher value further right", async () => {
    const sheet = buildStatsSheet(await percentTableOf(), PARTICIPATION, header);
    expect(sheet.decimalUnit).toBe("percent");
    expect(sheet.decimalAverage).toMatch(/ %$/);
    expect(sheet.categories.every((c) => c.mean !== null && c.mean >= 0 && c.mean <= 100 && / %$/.test(c.text))).toBe(true);
    // one decimal at most, as in the table: "74,3 %", not "74,30 %"
    expect(sheet.categories.every((c) => /^\d+(,\d)? %$/.test(c.text))).toBe(true);
    expect(sheet.categoryAxis).toMatchObject({ origin: 0, end: 100, unit: "percent", ticks: [0, 25, 50, 75, 100] });
    const html = statsSheetHtml(sheet, "de");
    expect(html).toContain("Gesamt Ø");
    expect(html).toContain("0 %");
    expect(html).toContain("100 %");
    // the first and last tick sit on the edge of the axis; their labels must not be cut off there
    expect(html).toMatch(/<svg class="axis"[^>]*overflow="visible"/);
  });
  it("draws a longer bar for a higher percent", () => {
    const base = synthetic({ areas: 2 });
    const sheet = { ...base, categoryAxis: { origin: 0, end: 100, unit: "percent" as const, ticks: [0, 50, 100] }, categories: [{ name: "A", mean: 90, text: "90 %" }, { name: "B", mean: 30, text: "30 %" }] };
    const bars = [...statsSheetHtml(sheet, "de").matchAll(/<div class="crow"[^>]*>.*?<line[^>]*\/><line x1="([\d.]+)" x2="([\d.]+)"/g)].map((m) => Number(m[2]) - Number(m[1]));
    expect(bars).toHaveLength(2);
    expect(bars[0]).toBeGreaterThan(bars[1]!);
  });
});
