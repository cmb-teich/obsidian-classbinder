import { describe, expect, it } from "vitest";
import { buildStatistics, categoryAxis } from "../../plugin/src/statistics.js";
import { buildTable } from "../../plugin/src/table-model.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";

async function statistics(courseId: string) {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const table = buildTable(store, await loadCourse(files, store, courseId), new Map(), true);
  return { table, stats: buildStatistics(table, "participation") };
}

describe("plugin: course statistics", () => {
  it("counts the final grades 1 to 6 like the table", async () => {
    const { table, stats } = await statistics("BY25-M");
    expect(stats.finals).toEqual(table.distribution);
  });

  it("averages every category over the students with a value", async () => {
    const { table, stats } = await statistics("AX23-D");
    const written = stats.categories.find((c) => c.id === "written")!;
    expect(written.name).toBe("Schriftliche Leistung");
    expect(written.mean?.toFixed(2).replace(".", ",")).toBe(table.averages.cells.get("written"));
  });

  it("gives the course mean of the participation per lesson in date order, with the number of marks", async () => {
    const { stats } = await statistics("AX23-D");
    expect(stats.participation.length).toBeGreaterThan(1);
    const dates = stats.participation.map((p) => p.date);
    expect([...dates].sort()).toEqual(dates);
    for (const p of stats.participation) {
      expect(p.count).toBeGreaterThan(0);
      expect(p.mean).toBeGreaterThanOrEqual(1);
      expect(p.mean).toBeLessThanOrEqual(6);
    }
  });

  it("lists every assessment outside the lessons with its grade distribution", async () => {
    const { table, stats } = await statistics("AX23-D");
    expect(stats.assessments.length).toBeGreaterThan(0);
    expect(stats.assessments.every((a) => a.categoryId !== "participation")).toBe(true);
    const total = stats.assessments.reduce((sum, a) => sum + a.counts.reduce((x, y) => x + y, 0), 0);
    const entries = table.rows.flatMap((r) => r.student.categories.filter((c) => c.categoryId !== "participation").flatMap((c) => c.entries));
    expect(total).toBe(entries.length);
  });
});

describe("plugin: statistics of a Q1 course in points", () => {
  it("counts finals and assessments on 15 to 0, lessons stay grades 1 to 6", async () => {
    const { table, stats } = await statistics("CZ24-IF");
    expect(stats.finals).toHaveLength(16);
    expect(stats.assessments.every((a) => a.counts.length === 16)).toBe(true);
    expect(stats.participation.length).toBeGreaterThan(0);
    expect(stats.participation.every((l) => l.mean >= 1 && l.mean <= 6)).toBe(true);
    expect(table.scale.unit).toBe("points");
  });
});

describe("plugin: statistics of a subject that calculates in percent", () => {
  async function percentStats() {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const own = { ...store, courses: { ...store.courses, courses: store.courses.courses.map((c) => (c.id === "AX23-D" ? { ...c, gradeKeyId: "ihk" } : c)) } };
    const table = buildTable(own, await loadCourse(files, own, "AX23-D"), new Map(), true);
    return { table, stats: buildStatistics(table, "participation") };
  }

  it("keeps the mean of every area as percent, between 0 and 100, and marks the chart as percent", async () => {
    const { table, stats } = await percentStats();
    const written = stats.categories.find((c) => c.id === "written")!;
    expect(written.isPercent).toBe(true);
    expect(written.mean).toBeGreaterThan(0);
    expect(written.mean).toBeLessThanOrEqual(100);
    expect(table.averages.cells.get("written")).toMatch(/ %$/);
    expect(stats.finals).toEqual(table.distribution);
  });
  it("leaves the final grades by grade and the areas of other keys as grades", async () => {
    const { stats } = await statistics("AX23-D");
    expect(stats.categories.every((c) => !c.isPercent)).toBe(true);
  });
});

describe("plugin: axis of the area chart", () => {
  it("runs from 1 (best) to 6 for grades and from 15 to 0 for points", () => {
    expect(categoryAxis({ unit: "grade", best: 1, worst: 6 }, false)).toMatchObject({ origin: 1, end: 6, unit: "grade" });
    expect(categoryAxis({ unit: "points", best: 15, worst: 0 }, false)).toMatchObject({ origin: 15, end: 0, unit: "points" });
  });
  it("runs from 0 to 100 % for percent, a higher value better and further right", () => {
    const axis = categoryAxis({ unit: "grade", best: 1, worst: 6 }, true);
    expect(axis).toMatchObject({ origin: 0, end: 100, unit: "percent" });
    expect(axis.ticks).toEqual([0, 25, 50, 75, 100]);
  });
});
