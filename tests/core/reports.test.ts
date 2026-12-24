import { describe, expect, it } from "vitest";
import {
  buildJsonReport,
  calculateCourse,
  jsonReportSchema,
  renderJsonReport,
  renderMarkdownReport,
} from "../../src/core/index.js";
import { courseRun, manual, type Scenario } from "../support/course.js";
import { entry, graded } from "../support/grading.js";

const scenario: Scenario = {
  entries: [
    entry({ studentId: "S02", categoryId: "written", scale: "percent", value: 75 }),
    graded("participation", 2, { studentId: "S02" }),
    graded("participation", 3),
    graded("assessment1", 2, { status: "pending" }),
  ],
  previousGrades: [{ studentId: "S02", suggested: 3 }, { studentId: "S03", suggested: 2, manual: 1 }],
  manualGrades: [manual("overall", 1, { reason: "Projekt sehr gut" })],
  patch: { categories: { assessment2: { name: "Präsentation | Plakat" } } },
};

const reports = (s: Scenario = scenario) => {
  const run = courseRun(s);
  const result = calculateCourse(run);
  return {
    json: renderJsonReport(buildJsonReport(result, run.manualGrades ?? [])),
    markdown: renderMarkdownReport(result),
  };
};

describe("T-AUS JSON result", () => {
  const { json } = reports();
  const report = jsonReportSchema.parse(JSON.parse(json));

  it("matches the schema and is sorted by student ID", () => {
    expect(report.students.map((s) => s.studentId)).toEqual(["S01", "S02", "S03"]);
  });
  it("contains exact values next to the display", () => {
    const s02 = report.students[1]!;
    expect(s02.currentAverage).toEqual({ exact: "2", decimal: "2.00" });
    expect(s02.previousTerm).toMatchObject({ grade: 3, share: { exact: "20" }, path: "included" });
    expect(s02.categories[0]).toMatchObject({ categoryId: "written", nominalWeight: 50, entries: [{ grade: { exact: "2" } }] });
  });
  it("keeps manual grade, reason, origins, steps and hints", () => {
    const s01 = report.students[0]!;
    expect([s01.suggestedGrade, s01.manualGrade, s01.finalGrade]).toEqual([3, 1, 1]);
    expect(s01.manualReasons).toEqual({ overall: "Projekt sehr gut" });
    expect(s01.origins["categories.assessment2.name"]).toBe("course");
    expect(s01.steps.some((step) => step.includes("Gewichtung 20"))).toBe(true);
    expect(s01.hints.map((h) => h.code)).toEqual(["W04"]);
  });
  it("is the same byte for byte on every run", () => expect(reports().json).toBe(json));
});

describe("T-AUS Markdown result", () => {
  const { markdown } = reports();
  const rows = markdown.split("\n").filter((line) => /^\| S\d\d /.test(line));

  it("has a row for every student and a step list", () => {
    expect(rows.map((r) => r.slice(2, 5))).toEqual(["S01", "S02", "S03"]);
    expect(markdown).toContain("### S02");
    expect(markdown).toMatch(/\d\. Schriftliche Leistung: 75 % → 2; .*Gewichtung 50/);
  });
  it("shows categories, mean, suggestion, manual and final grade and hints", () => {
    expect(markdown).toContain("| Kürzel | Schriftliche Leistung | Mitarbeit | Teilleistung 1 |");
    expect(rows[0]).toBe("| S01 | – | 3,00 | – | – | – | 3,00 | 3,0 | 3 | 1 | 1 | W04 |");
    expect(rows[1]).toMatch(/^\| S02 \| 2,00 \| 2,00 \| – \| – \| 3 \| 2,20 \| 2,2 \| 2 \| – \| 2 \|/);
  });
  it("shows a previous term that cannot count in brackets and explains it", () => {
    expect(rows.find((r) => r.startsWith("| S03 "))).toContain("| (1) |");
    expect(markdown).toContain("keine aktuelle Leistung");
  });
  it("escapes table separators in names", () => expect(markdown).toContain("Präsentation \\| Plakat"));
  it("never shows the reason of a manual grade", () => expect(markdown).not.toContain("Projekt sehr gut"));
  it("is the same byte for byte on every run", () => expect(reports().markdown).toBe(markdown));
});
