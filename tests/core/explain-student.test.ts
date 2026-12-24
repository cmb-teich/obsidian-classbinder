import { describe, expect, it } from "vitest";
import { explainStudent } from "../../src/core/index.js";
import { first, manual, type Scenario } from "../support/course.js";
import { entry, graded } from "../support/grading.js";

const explain = (scenario: Scenario) => explainStudent(first(scenario));
const stepWith = (steps: string[], text: string) =>
  steps.find((s) => s.includes(text) && (text === "Abweichend" || !s.startsWith("Abweichend"))) ?? `no step with "${text}"`;

const a9 = [
  entry({ categoryId: "written", scale: "percent", value: 75 }),
  graded("participation", 2),
  graded("assessment1", 2),
  graded("assessment2", 2),
];

describe("T-AUS step list", () => {
  const steps = explain({ entries: a9, previousGrades: [{ studentId: "S01", suggested: 5 }] });

  it("names every category with its entries and applied weights", () => {
    expect(stepWith(steps, "Schriftliche Leistung")).toMatch(/75 % → 2.*Gewichtung 50.*50 %/);
    expect(stepWith(steps, "Teilleistung 2")).toMatch(/Gewichtung 10.*10 %/);
  });
  it("shows the current average, the previous term and the rounding", () => {
    expect(stepWith(steps, "Mittel der Bereiche")).toContain("2,00");
    expect(stepWith(steps, "Vorhalbjahr")).toMatch(/Note 5.*20 %.*2,60/);
    expect(stepWith(steps, "Dezimalnote")).toMatch(/2,6.*Vorschlag 3 \(befriedigend\)/);
    expect(steps.at(-1)).toMatch(/Endnote 3 \(befriedigend\)/);
  });
  it("describes points, entry weights and entries of a renormalised category", () => {
    const s = explain({
      entries: [entry({ categoryId: "written", scale: "points", value: 37, max: 50, weight: 2 }), graded("participation", 1)],
    });
    expect(stepWith(s, "Schriftliche Leistung")).toMatch(/37 von 50 Punkten → 3 \(zählt 2-fach\).*71,43 %/);
    expect(stepWith(s, "Teilleistung 1")).toMatch(/keine Note/);
  });
  it("marks inactive categories, zero weights and manual category grades", () => {
    const s = explain({
      entries: [graded("participation", 3), graded("assessment1", 4)],
      manualGrades: [manual("assessment1", 2)],
      patch: { categories: { assessment2: { isActive: false }, written: { weight: 0 } } },
    });
    expect(stepWith(s, "Teilleistung 2")).toContain("abgeschaltet");
    expect(stepWith(s, "Schriftliche Leistung")).toContain("Gewichtung 0");
    expect(stepWith(s, "Teilleistung 1")).toMatch(/gesetzte Note 2.*berechnet 4,00/);
  });
  it("writes a set category grade with one decimal as 2,3", () => {
    const s = explain({ entries: [graded("assessment1", 4)], manualGrades: [manual("assessment1", 2.3)] });
    expect(stepWith(s, "Teilleistung 1")).toMatch(/gesetzte Note 2,3 \(berechnet 4,00\)/);
  });
  it("lists settings that differ from the defaults", () => {
    const s = explain({ entries: a9, patch: { categories: { assessment2: { weight: 30 } } } });
    expect(stepWith(s, "Abweichend")).toContain("Gewichtung von „Teilleistung 2“ (Kurs)");
  });
  it("names a changed previous-term setting in words, not as a data path", () => {
    const s = explain({ entries: a9, previousGrades: [{ studentId: "S01", suggested: 5 }], patch: { previousTerm: { isActive: true } } });
    expect(stepWith(s, "Abweichend")).toContain("Vorhalbjahr einbeziehen (Kurs)");
    expect(stepWith(s, "Abweichend")).not.toContain("previousTerm");
  });
  it("shows both ways for a lenient previous term", () => {
    const s = explain({
      entries: a9,
      previousGrades: [{ studentId: "S01", suggested: 5 }],
      patch: { previousTerm: { isLenient: true } },
    });
    expect(stepWith(s, "wohlwollend")).toMatch(/mit Vorhalbjahr 2,60 → 3.*ohne 2,00 → 2.*ohne Vorhalbjahr/);
  });
  it("names a switched-off or missing previous term", () => {
    expect(stepWith(explain({ entries: a9 }), "Vorhalbjahr")).toContain("keine Note");
    expect(stepWith(explain({ entries: a9, patch: { previousTerm: { isActive: false } } }), "Vorhalbjahr")).toContain(
      "abgeschaltet",
    );
  });
  it("names the previous-term grade that cannot count without current work (W03)", () => {
    const s = explain({ previousGrades: [{ studentId: "S01", suggested: 3 }] });
    expect(stepWith(s, "Vorhalbjahr")).toMatch(/Note 3.*zählt nicht.*keine aktuelle Leistung/);
  });
  it("names other rounding rules", () => {
    const s = explain({ entries: a9, patch: { rounding: { gradeFromAverage: "commercial" } } });
    expect(stepWith(s, "Rundung")).toMatch(/kaufmännisch.*Vorschlag 2 \(gut\)/);
  });
  it("lets a manual overall grade win and keeps the suggestion visible", () => {
    const s = explain({ entries: a9, manualGrades: [manual("overall", 1)] });
    expect(s.at(-1)).toMatch(/Gesetzte Note 1 \(sehr gut\) ist die Endnote.*Vorschlag 2/);
  });
  it("explains why there is no grade", () => {
    const s = explain({ manualGrades: [manual("overall", 4)] });
    expect(stepWith(s, "Mittel der Bereiche")).toContain("keine");
    expect(s.at(-1)).toMatch(/Gesetzte Note 4.*kein Vorschlag/);
  });
});
