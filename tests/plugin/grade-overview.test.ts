import { describe, expect, it } from "vitest";
import { buildGradeOverview, gradeOverviewFileName, type GradeOverview, type OverviewRow } from "../../plugin/src/grade-overview.js";
import { CONTENT_HEIGHT_MM, CONTENT_WIDTH_MM, layoutOverview, MIN_FONT_PT } from "../../plugin/src/grade-overview-layout.js";
import { gradeOverviewHtml } from "../../plugin/src/grade-overview-html.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { buildTable, sortRows, type Table } from "../../plugin/src/table-model.js";
import { inLanguage } from "../../src/core/index.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const header = { className: "AX23", subject: "D", term: "2026/27-1", teacher: "Lehrkraft Beispiel", exportDate: "2027-01-29", display: "names" as const, closed: false };

async function tableOf(courseId: string, showNames = true): Promise<Table> {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, courseId);
  const names = new Map(data.result.students.map((s, i) => [s.studentId, `Testperson ${String(i + 1).padStart(2, "0")}`]));
  const table = buildTable(store, data, names, showNames);
  return { ...table, rows: sortRows(table.rows, { column: "name", ascending: true }) };
}

const cell = (text: string, manual = false) => ({ text, manual });

/** A model without a store, to test the layout with sizes the dummy data does not have. */
function synthetic(o: { people: number; items?: number[]; weights?: number[]; nameLength?: number; unit?: "grade" | "points"; previous?: boolean; longAreas?: boolean }): GradeOverview {
  const counts = o.items ?? [2, 2, 0];
  const areas = counts.map((n, a) => ({
    id: `a${a}`,
    name: a === counts.length - 1 ? "Mitarbeit" : o.longAreas ? `Bereich ${a + 1} mit sehr langem Namen (Zusatz)` : `Bereich ${a + 1}`,
    weight: `${o.weights?.[a] ?? 30} %`,
    weightValue: o.weights?.[a] ?? 30,
    counts: true,
    items: Array.from({ length: n }, (_, i) => ({ label: `B${a + 1}.${i + 1}`, date: `${String((i % 28) + 1).padStart(2, "0")}.10.` })),
  }));
  const rows: OverviewRow[] = Array.from({ length: o.people }, (_, i) => ({
    number: i + 1,
    name: `${"Anna".padEnd(o.nameLength ?? 16, "x")} ${i + 1}`,
    items: areas.map((a) => a.items.map(() => "2,3")),
    mean: areas.map(() => cell("2,33")),
    previous: o.previous ? "3" : "",
    decimal: "2,41",
    final: cell("2", i === 1),
  }));
  return {
    className: "AX23",
    subject: "D",
    term: "1. Halbjahr 2026/27",
    teacher: "Lehrkraft Beispiel",
    asOf: "29.01.2027",
    display: "names",
    unit: o.unit ?? "grade",
    decimalUnit: o.unit ?? "grade",
    areas,
    previous: o.previous ? { weight: "20 %" } : null,
    rows,
    courseAverage: "2,97",
    finalAverage: "3,0",
    distribution: (o.unit === "points" ? Array.from({ length: 16 }, (_, i) => 15 - i) : [1, 2, 3, 4, 5, 6]).map((m) => ({ mark: String(m), count: 1 })),
  };
}

const pagesOf = (html: string) => html.match(/<article class="page/g)?.length ?? 0;
const rowsOf = (html: string) => html.match(/<tr class="person/g)?.length ?? 0;

describe("plugin: grade overview, content from the table", () => {
  it("has class, subject, term, teacher and the date", async () => {
    const overview = buildGradeOverview(await tableOf("AX23-D"), header);
    expect(overview).toMatchObject({ className: "AX23", subject: "D", term: "1. Halbjahr 2026/27", teacher: "Lehrkraft Beispiel", asOf: "29.01.2027", unit: "grade" });
  });

  it("has one area per category with its weight, the single assessments held with date, and participation last without any", async () => {
    const table = await tableOf("AX23-D");
    const overview = buildGradeOverview(table, header);
    expect(overview.areas.map((a) => [a.name, a.weight])).toEqual([
      ["Schriftliche Leistung", "50 %"],
      ["Teilleistung 1 (Präsentation)", "20 %"],
      ["Teilleistung 2 (Projekt)", "10 %"],
      ["Mitarbeit", "20 %"],
    ]);
    const written = overview.areas[0]!;
    expect(written.items).toHaveLength(table.columns[0]!.details.length);
    expect(written.items[0]!.date).toMatch(/^\d{2}\.\d{2}\.$/);
    expect(overview.areas.at(-1)!.items).toEqual([]);
  });

  it("takes every number from the table and calculates nothing again", async () => {
    const table = await tableOf("AX23-D");
    const overview = buildGradeOverview(table, header);
    expect(overview.rows).toHaveLength(table.rows.length);
    overview.rows.forEach((row, i) => {
      const source = table.rows[i]!;
      expect(row.number).toBe(i + 1);
      expect(row.name).toBe(source.label);
      expect(row.decimal).toBe(source.decimal);
      expect(row.final.text).toBe(source.final.grade === null ? "–" : String(source.final.grade));
      expect(row.mean.map((m) => m.text)).toEqual(table.columns.map((c) => source.cells.get(c.id)!.text));
    });
    expect(overview.courseAverage).toBe(table.averages.decimal);
    expect(overview.finalAverage).toBe(table.averages.final);
    expect(overview.distribution.map((d) => d.count)).toEqual(table.distribution);
    expect(overview.distribution.map((d) => d.mark)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("shows the previous term only where it counts, with its weight in the head", async () => {
    const table = await tableOf("AX23-D");
    const overview = buildGradeOverview(table, header);
    expect(overview.previous).toEqual({ weight: "20 %" });
    overview.rows.forEach((row, i) => {
      const p = table.rows[i]!.previousTerm;
      expect(row.previous).toBe(p?.counts ? String(p.grade) : "");
    });
    expect(overview.rows.some((r) => r.previous !== "")).toBe(true);
  });

  it("leaves the previous term out when nobody has it counted", async () => {
    const table = await tableOf("AX23-D");
    const nobody: Table = { ...table, rows: table.rows.map((r) => ({ ...r, previousTerm: r.previousTerm && { ...r.previousTerm, counts: false } })) };
    expect(buildGradeOverview(nobody, header).previous).toBeNull();
  });

  it("marks a final grade the teacher has set and a category value set by hand", async () => {
    const table = await tableOf("AX23-D");
    const manual: Table = { ...table, rows: table.rows.map((r, i) => (i === 0 ? { ...r, final: { ...r.final, isManual: true }, cells: new Map([...r.cells].map(([k, c]) => [k, { ...c, isManual: true }])) } : r)) };
    const overview = buildGradeOverview(manual, header);
    expect(overview.rows[0]!.final.manual).toBe(true);
    expect(overview.rows[0]!.mean.every((m) => m.manual)).toBe(true);
    expect(overview.rows[1]!.final.manual).toBe(false);
  });

  it("shows codes instead of names when the names are hidden", async () => {
    const table = await tableOf("AX23-D", false);
    const overview = buildGradeOverview(table, { ...header, display: "ids" });
    expect(overview.display).toBe("ids");
    expect(overview.rows.map((r) => r.name)).toEqual(table.rows.map((r) => r.studentId));
    expect(overview.rows.every((r) => /^[A-Z]{1,2}\d{2,4}$/.test(r.name))).toBe(true);
  });

  it("knows the points of a course in Q1/Q2: 15 to 0 and the points average", async () => {
    const overview = buildGradeOverview(await tableOf("CZ24-IF"), { ...header, className: "CZ24", subject: "IF" });
    expect(overview.unit).toBe("points");
    const html = gradeOverviewHtml(overview, "de");
    expect(html).toContain("Punktedurchschnitt");
  });

  it("names only the awarded point values in the distribution, best first, and every mark 1 to 6 for grades", async () => {
    const points = buildGradeOverview(await tableOf("CZ24-IF"), { ...header, className: "CZ24", subject: "IF" });
    expect(points.distribution.length).toBeGreaterThan(0);
    expect(points.distribution.length).toBeLessThan(16);
    expect(points.distribution.every((d) => d.count > 0)).toBe(true);
    const marks = points.distribution.map((d) => Number(d.mark));
    expect(marks).toEqual([...marks].sort((a, b) => b - a));
    expect(points.distribution.reduce((sum, d) => sum + d.count, 0)).toBe(points.rows.filter((r) => r.final.text !== "–").length);
    const grades = buildGradeOverview(await tableOf("AX23-D"), header);
    expect(grades.distribution.map((d) => d.mark)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(grades.distribution.some((d) => d.count === 0)).toBe(true);
  });

  it("shows a dash instead of an empty distribution when no point value is awarded", () => {
    const overview = { ...synthetic({ people: 2, unit: "points" }), distribution: [] };
    const html = gradeOverviewHtml(overview, "de");
    expect(html).toMatch(/Verteilung der Endnoten \(Anzahl × Punkte\):<\/span> –/);
  });

  it("names a closed term", async () => {
    const overview = buildGradeOverview(await tableOf("AX23-D"), { ...header, closed: true });
    expect(overview.term).toBe("1. Halbjahr 2026/27 (abgeschlossen)");
  });

  it("copes with a course without any grade", async () => {
    const table = await tableOf("AX23-D-26-27-2");
    const overview = buildGradeOverview(table, { ...header, term: "2026/27-2" });
    expect(overview.rows.every((r) => r.final.text === "–" && r.decimal === "–")).toBe(true);
    expect(overview.courseAverage).toBe("–");
    const html = gradeOverviewHtml(overview, "de");
    expect(pagesOf(html)).toBe(1);
    expect(rowsOf(html)).toBe(overview.rows.length);
  });
});

describe("plugin: grade overview, layout", () => {
  it("puts one person on one page with a large font", () => {
    const layout = layoutOverview(synthetic({ people: 1 }));
    expect(layout.pages).toEqual([1]);
    expect(layout.font).toBeGreaterThanOrEqual(9);
  });

  it("puts 30 people on one page, not smaller than the readable minimum", () => {
    for (const items of [[2, 2, 0], [3, 2, 1, 0], [4, 2, 0]]) {
      const layout = layoutOverview(synthetic({ people: 30, items, previous: true }));
      expect(layout.pages).toEqual([30]);
      expect(layout.font).toBeGreaterThanOrEqual(MIN_FONT_PT);
      expect(layout.usedHeightMm).toBeLessThanOrEqual(CONTENT_HEIGHT_MM);
    }
  });

  it("spreads 35 people evenly over two pages and repeats the head and the foot", () => {
    const overview = synthetic({ people: 35 });
    expect(layoutOverview(overview).pages).toEqual([18, 17]);
    const html = gradeOverviewHtml(overview, "de");
    expect(pagesOf(html)).toBe(2);
    expect(html.match(/<h1>Notenübersicht<\/h1>/g)).toHaveLength(2);
    expect(html.match(/<thead>/g)).toHaveLength(2);
    expect(rowsOf(html)).toBe(35);
    expect(html).toContain("Seite 1 von 2");
    expect(html).toContain("Seite 2 von 2");
    expect(html.match(/Dezimalnoten Ø/g)).toHaveLength(2);
  });

  it("has no page number on a single page", () => {
    expect(gradeOverviewHtml(synthetic({ people: 12 }), "de")).not.toContain("Seite 1 von");
  });

  it("drops single assessments of the widest areas first when there are too many, and says so, but keeps every area mean", () => {
    const overview = synthetic({ people: 30, items: [14, 12, 10, 0], previous: true });
    const layout = layoutOverview(overview);
    expect(layout.itemsShown.some((shown) => !shown)).toBe(true);
    expect(layout.itemsShown[0]).toBe(false);
    expect(layout.tableWidthMm).toBeLessThanOrEqual(CONTENT_WIDTH_MM + 0.01);
    expect(layout.font).toBeGreaterThanOrEqual(MIN_FONT_PT);
    const html = gradeOverviewHtml(overview, "de");
    expect(html).toContain("Einzelleistungen");
    expect(html.match(/class="mean/g)!.length).toBe(overview.areas.length * 30);
    expect(rowsOf(html)).toBe(30);
  });

  it("gives up single assessments in the areas with the least weight first, as the example of 50 %, 20 % and 10 % shows", () => {
    // The widest area is the one with the most weight: it must stay while the light ones go.
    const overview = synthetic({ people: 30, items: [14, 12, 10, 0], weights: [50, 20, 10, 20], previous: true });
    const layout = layoutOverview(overview);
    expect(layout.itemsShown[2]).toBe(false);
    // Whatever goes, an area with more weight never goes before one with less.
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (overview.areas[a]!.weightValue > overview.areas[b]!.weightValue && !layout.itemsShown[a]) expect(layout.itemsShown[b]).toBe(false);
  });

  it("takes the broader area first when the weight is equal, and goes through the order one area at a time", () => {
    const equal = synthetic({ people: 30, items: [16, 22, 18, 0], weights: [25, 25, 25, 25], previous: true });
    const layout = layoutOverview(equal);
    expect(layout.itemsShown[1]).toBe(false);
    const order = [1, 2, 0];
    const gone = order.map((a) => !layout.itemsShown[a]);
    expect(gone).toEqual([...gone].sort((a, b) => Number(b) - Number(a)));
  });

  it("leaves areas without a weight out first", () => {
    const overview = synthetic({ people: 30, items: [14, 12, 10, 0], weights: [50, 0, 20, 30], previous: true });
    overview.areas[1]!.counts = false;
    const layout = layoutOverview(overview);
    expect(layout.itemsShown[1]).toBe(false);
  });

  it("names the areas that lack single assessments in the legend, and only those", () => {
    const overview = synthetic({ people: 30, items: [14, 12, 10, 0], weights: [50, 20, 10, 20], previous: true });
    const layout = layoutOverview(overview);
    const lacking = overview.areas.filter((_, a) => !layout.itemsShown[a]).map((a) => a.name);
    expect(lacking.length).toBeGreaterThan(0);
    const html = gradeOverviewHtml(overview, "de");
    const note = html.match(/<span>(Einzelleistungen[^<]*)<\/span>/)![1]!;
    expect(note).toBe(`Einzelleistungen aus Platzgründen ausgelassen bei: ${lacking.join(", ")}`);
    for (const area of overview.areas.filter((_, a) => layout.itemsShown[a])) expect(note).not.toContain(area.name);
    expect(layout.omitted).toEqual(lacking);
    inLanguage("en", () => {
      const english = layoutOverview(overview).omitted;
      expect(english.length).toBeGreaterThan(0);
      expect(gradeOverviewHtml(overview, "en")).toContain(`Single assessments left out to make room for: ${english.join(", ")}`);
    });
  });

  it("keeps the foot on the page when the legend names long areas", () => {
    const overview = synthetic({ people: 30, items: [14, 12, 10, 0], weights: [50, 20, 10, 20], longAreas: true });
    const layout = layoutOverview(overview);
    expect(layout.omitted.length).toBeGreaterThan(0);
    for (const used of layout.pageHeightsMm) expect(used).toBeLessThanOrEqual(CONTENT_HEIGHT_MM);
  });

  it("keeps all single assessments when they fit", () => {
    const layout = layoutOverview(synthetic({ people: 20, items: [3, 2, 0] }));
    expect(layout.itemsShown).toEqual([true, true, true]);
    expect(gradeOverviewHtml(synthetic({ people: 20, items: [3, 2, 0] }), "de")).not.toContain("aus Platzgründen");
  });

  it("never cuts a name: a long name wraps and stays whole", () => {
    const overview = synthetic({ people: 30, nameLength: 90 });
    const layout = layoutOverview(overview);
    expect(Math.max(...layout.rowLines)).toBeGreaterThanOrEqual(2);
    const html = gradeOverviewHtml(overview, "de");
    for (const row of overview.rows) expect(html).toContain(row.name);
    expect(html).not.toContain("text-overflow");
    expect(layout.tableWidthMm).toBeLessThanOrEqual(CONTENT_WIDTH_MM + 0.01);
  });

  it("fills a page for every size without leaving the page and without losing a person", () => {
    for (const people of [1, 2, 7, 17, 29, 30, 31, 35, 64, 65, 100]) {
      for (const items of [[0], [2, 0], [5, 4, 3, 0], [20, 15, 10, 0]]) {
        const overview = synthetic({ people, items, previous: people % 2 === 0, nameLength: people % 3 === 0 ? 60 : 12 });
        const layout = layoutOverview(overview);
        expect(layout.pages.reduce((a, b) => a + b, 0)).toBe(people);
        expect(layout.tableWidthMm).toBeLessThanOrEqual(CONTENT_WIDTH_MM + 0.01);
        expect(layout.font).toBeGreaterThanOrEqual(MIN_FONT_PT);
        expect(layout.pages.every((n) => n > 0)).toBe(true);
        for (const used of layout.pageHeightsMm) expect(used).toBeLessThanOrEqual(CONTENT_HEIGHT_MM);
      }
    }
  });

  it("wraps long area names in the head and still stays on the page", () => {
    const overview = synthetic({ people: 30, items: [2, 1, 0], longAreas: true });
    const layout = layoutOverview(overview);
    expect(layout.groupLines).toBeGreaterThanOrEqual(2);
    for (const used of layout.pageHeightsMm) expect(used).toBeLessThanOrEqual(CONTENT_HEIGHT_MM);
    expect(gradeOverviewHtml(overview, "de")).toContain("Bereich 1 mit sehr langem Namen (Zusatz)");
  });

  it("is A4 landscape, black and grey, with the final grade in bold and no remarks or notes", () => {
    const html = gradeOverviewHtml(synthetic({ people: 3 }), "de");
    expect(html).toContain("size: A4 landscape");
    expect(html).toContain('<td class="final">');
    expect(html).not.toMatch(/Bemerkung|Notiz|<img|<svg/);
    // Only greys: every colour in the page has equal red, green and blue.
    for (const [, hex] of html.matchAll(/#([0-9a-f]{3}|[0-9a-f]{6})\b/gi)) {
      const parts = hex!.length === 3 ? [...hex!].map((c) => c + c) : (hex!.match(/../g) ?? []);
      expect(new Set(parts.map((p) => p.toLowerCase())).size).toBe(1);
    }
  });

  it("marks a set final grade with a star and explains it in the legend only when one occurs", () => {
    const html = gradeOverviewHtml(synthetic({ people: 3 }), "de");
    expect(html).toContain('<span class="set">*</span>');
    expect(html).toContain("* = selbst gesetzt");
    const none = synthetic({ people: 1 });
    expect(gradeOverviewHtml(none, "de")).not.toContain("* = selbst gesetzt");
  });

  it("shows the course average and the distribution of the final grades in the foot", () => {
    const html = gradeOverviewHtml(synthetic({ people: 5 }), "de");
    expect(html).toContain("Dezimalnoten Ø 2,97 · Endnoten Ø 3,0");
    expect(html).not.toContain("Kursschnitt");
    expect(html).toContain("Verteilung der Endnoten (Anzahl × Note)");
    expect(html).toContain("1 × 1 · 1 × 2 · 1 × 3 · 1 × 4 · 1 × 5 · 1 × 6");
  });

  it("reads the distribution as count × grade, with the zero counts, and as count × points for points", () => {
    const grades = synthetic({ people: 5 });
    grades.distribution = [{ mark: "1", count: 0 }, { mark: "2", count: 8 }, { mark: "3", count: 10 }];
    expect(gradeOverviewHtml(grades, "de")).toContain("0 × 1 · 8 × 2 · 10 × 3");
    const points = { ...synthetic({ people: 5, unit: "points" }), distribution: [{ mark: "12", count: 1 }, { mark: "11", count: 1 }, { mark: "9", count: 2 }] };
    const html = gradeOverviewHtml(points, "de");
    expect(html).toContain("Verteilung der Endnoten (Anzahl × Punkte)");
    expect(html).toContain("1 × 12 P. · 1 × 11 P. · 2 × 9 P.");
    const en = inLanguage("en", () => gradeOverviewHtml(points, "en"));
    expect(en).toContain("Distribution of the final grades (count × points)");
    expect(en).toContain("1 × 12 pts · 1 × 11 pts · 2 × 9 pts");
    const enGrades = inLanguage("en", () => gradeOverviewHtml(grades, "en"));
    expect(enGrades).toContain("(count × grade)");
    expect(enGrades).toContain("0 × 1 · 8 × 2 · 10 × 3");
  });

  it("escapes every value", () => {
    const overview = synthetic({ people: 1 });
    overview.rows[0]!.name = '<script>alert("x")</script>';
    overview.teacher = "<b>Lehrkraft</b>";
    const html = gradeOverviewHtml(overview, "de");
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<b>Lehrkraft");
    expect(html).toContain("&lt;script&gt;");
  });

  it("is deterministic", () => {
    const overview = synthetic({ people: 30, items: [4, 3, 0], previous: true });
    expect(gradeOverviewHtml(overview, "de")).toBe(gradeOverviewHtml(overview, "de"));
  });

  it("speaks English in the English interface", () => {
    const html = inLanguage("en", () => gradeOverviewHtml(synthetic({ people: 35 }), "en"));
    expect(html).toContain("Grade overview");
    expect(html).toContain("Page 1 of 2");
    expect(html).toContain("Decimal grades avg 2,97 · Final grades avg 3,0");
    expect(html).not.toContain("Class average");
    expect(html).not.toContain("Notenübersicht");
  });

  it("names the kind of both averages in the foot: points average for points, in German and English", () => {
    const points = synthetic({ people: 3, unit: "points" });
    expect(gradeOverviewHtml(points, "de")).toContain("Punktedurchschnitt 2,97 · Endnoten Ø 3,0");
    expect(inLanguage("en", () => gradeOverviewHtml(points, "en"))).toContain("Points average 2,97 · Final grades avg 3,0");
  });
});

describe("plugin: grade overview, file name", () => {
  it("names class, subject and term, without characters a file cannot have", () => {
    expect(gradeOverviewFileName("AX23", "D", "2026/27-1")).toBe("Notenübersicht AX23 D 2026-27-1.pdf");
    expect(gradeOverviewFileName("A/X", "D:E", "2026/27-1")).toBe("Notenübersicht A-X D-E 2026-27-1.pdf");
  });
});

async function percentTableOf(): Promise<Table> {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const own = { ...store, courses: { ...store.courses, courses: store.courses.courses.map((c) => (c.id === "AX23-D" ? { ...c, gradeKeyId: "ihk" } : c)) } };
  return buildTable(own, await loadCourse(files, own, "AX23-D"), new Map(), true);
}

describe("plugin: grade overview of a subject that calculates in percent", () => {
  it("heads the total column as percent and shows percent values and the averages in percent", async () => {
    const overview = buildGradeOverview(await percentTableOf(), header);
    expect(overview.decimalUnit).toBe("percent");
    expect(overview.rows.find((r) => r.decimal !== "–")!.decimal).toMatch(/ %$/);
    expect(overview.courseAverage).toMatch(/ %$/);
    const html = gradeOverviewHtml(overview, "de");
    expect(html).toContain("Gesamt in Prozent");
  });
});
