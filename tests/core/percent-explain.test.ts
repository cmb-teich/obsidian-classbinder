import { describe, expect, it } from "vitest";
import { explainStudent, formatPercent, Fraction } from "../../src/core/index.js";
import { first, manual } from "../support/course.js";
import { entry, graded } from "../support/grading.js";

const run = (entries: object[], extra: object = {}) => first({ patch: { gradeKeyId: "ihk", allowsDecimalGrades: true }, entries: entries as never, ...extra });
const explain = (entries: object[], extra: object = {}) => explainStudent(run(entries, extra));

const entries = [
  entry({ categoryId: "written", scale: "percent", value: 80 }),
  graded("participation", 2),
  graded("participation", 3),
  graded("assessment1", 2),
];

describe("percent path: how the grade comes about", () => {
  const steps = explain(entries);

  it("names the areas in percent: a percent entry as it is, grades as their mean and percent", () => {
    expect(steps.find((s) => s.startsWith("Schriftliche Leistung"))).toMatch(/80 %.*Gewichtung 50.*zählt mit 55,56 %/);
    expect(steps.find((s) => s.startsWith("Mitarbeit"))).toMatch(/Notenschnitt 2,5.*= 81 %.*Gewichtung 20/);
    expect(steps.find((s) => s.startsWith("Teilleistung 1"))).toMatch(/Notenschnitt 2.*= 85 %/);
  });
  it("shows the total in percent and how it becomes the grade", () => {
    expect(steps.find((s) => s.includes("Mittel der Bereiche"))).toContain("81,3 %");
    expect(steps.find((s) => s.startsWith("Gesamt"))).toMatch(/81,3 %.*Vorschlag 2 \(gut\)/);
    expect(steps.at(-1)).toMatch(/Endnote 2 \(gut\)/);
  });
  it("names a set grade of an area with its percent and a set overall grade", () => {
    const set = explain(entries, { manualGrades: [manual("participation", 3), manual("overall", 1)] });
    expect(set.find((s) => s.startsWith("Mitarbeit"))).toMatch(/gesetzte Note 3 = 73 %.*berechnet 81 %/);
    expect(set.at(-1)).toMatch(/Gesetzte Note 1.*Vorschlag/);
  });
  it("does not change the steps of a key that calculates with grades", () => {
    const plain = explainStudent(first({ entries: entries as never }));
    expect(plain.some((s) => s.includes("Notenschnitt"))).toBe(false);
    expect(plain.find((s) => s.startsWith("Mitarbeit"))).toMatch(/Mittel/);
  });
});

describe("percent shown", () => {
  it("cuts to one place like the grade does, without a needless zero", () => {
    expect(formatPercent(Fraction.of(85))).toBe("85 %");
    expect(formatPercent(Fraction.of(8133, 100))).toBe("81,3 %");
    expect(formatPercent(Fraction.of(8199, 100))).toBe("81,9 %");
  });
});
