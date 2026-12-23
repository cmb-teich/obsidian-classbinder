import { describe, expect, it } from "vitest";
import { distribute, formatRange, parseRange, plannedOf, suggestedPlan } from "../../plugin/src/assessment-plan.js";
import { profileSchema, type Profile } from "../../src/core/index.js";
import { read } from "../support/fixtures.js";

const defaults = profileSchema.parse(JSON.parse(read("fixtures/store/settings.json")).defaults);
const range = (min: number, max = min) => ({ min, max });

describe("plugin: suggested number of assessments (example numbers per track)", () => {
  it("reads the table of the track by hours in the term: one hour a week is 20 hours", () => {
    // AV (3.2.3, 3.2.5): one double lesson a week = 40 hours, two = 80 hours.
    expect(suggestedPlan({ track: "A-AV", term: "2026/27-1", hoursPerWeek: 2, isWritten: true })).toEqual({ written: range(2), other: range(1) });
    expect(suggestedPlan({ track: "A-AV", term: "2026/27-1", hoursPerWeek: 4, isWritten: true })).toEqual({ written: range(2, 3), other: range(2, 3) });
    // Berufsschule (3.1.3, 3.1.5) and Berufsfachschule (3.3.3, 3.3.5).
    expect(suggestedPlan({ track: "A", term: "2026/27-1", hoursPerWeek: 4, isWritten: true })).toEqual({ written: range(3), other: range(3) });
    expect(suggestedPlan({ track: "B", term: "2026/27-1", hoursPerWeek: 1, isWritten: true })).toEqual({ written: range(1), other: range(2) });
  });

  it("gives no written work and the other row of the table for a subject without written work", () => {
    expect(suggestedPlan({ track: "A", term: "2026/27-1", hoursPerWeek: 2, isWritten: false })).toEqual({ written: null, other: range(2) });
    expect(suggestedPlan({ track: "A-AV", term: "2026/27-1", hoursPerWeek: 4, isWritten: false })).toEqual({ written: null, other: range(3) });
  });

  it("rounds odd hours up to the next column and stays in the last column above 80 hours", () => {
    expect(suggestedPlan({ track: "A", term: "2026/27-1", hoursPerWeek: 1.5, isWritten: true }).written).toEqual(range(1));
    expect(suggestedPlan({ track: "A", term: "2026/27-1", hoursPerWeek: 2.5, isWritten: true }).written).toEqual(range(2));
    expect(suggestedPlan({ track: "A", term: "2026/27-1", hoursPerWeek: 6, isWritten: true }).written).toEqual(range(3));
  });

  it("Anlage C: per school year as many as weekly hours, at least one per term; two part assessments per written one", () => {
    expect(suggestedPlan({ track: "C", term: "2026/27-1", hoursPerWeek: 2, isWritten: true })).toEqual({ written: range(1), other: range(2) });
    expect(suggestedPlan({ track: "C", term: "2026/27-2", hoursPerWeek: 3, isWritten: true })).toEqual({ written: range(2), other: range(4) });
    expect(suggestedPlan({ track: "C", term: "2026/27-1", hoursPerWeek: 1, isWritten: true })).toEqual({ written: range(1), other: range(2) });
  });

  it("Anlage D: Klausuren by phase and term, independent of the hours (3.5.3)", () => {
    expect(suggestedPlan({ track: "D-EF", term: "2026/27-1", hoursPerWeek: null, isWritten: true }).written).toEqual(range(1, 2));
    expect(suggestedPlan({ track: "D-EF", term: "2026/27-2", hoursPerWeek: null, isWritten: true }).written).toEqual(range(2));
    expect(suggestedPlan({ track: "D-Q", term: "2026/27-1", hoursPerWeek: null, isWritten: true }).written).toEqual(range(2));
  });

  it("suggests nothing without hours where the table needs them", () => {
    expect(suggestedPlan({ track: "A-AV", term: "2026/27-1", hoursPerWeek: null, isWritten: true })).toEqual({ written: null, other: null });
  });
});

describe("plugin: spreading other assessments over the categories", () => {
  it("fills the first category first, evenly", () => {
    expect(distribute(range(3), ["assessment1", "assessment2"])).toEqual({ assessment1: range(2), assessment2: range(1) });
    expect(distribute(range(4), ["assessment1", "assessment2"])).toEqual({ assessment1: range(2), assessment2: range(2) });
    expect(distribute(range(2, 3), ["assessment1", "assessment2"])).toEqual({ assessment1: range(1, 2), assessment2: range(1) });
  });

  it("leaves a category without a plan when nothing is left for it", () => {
    expect(distribute(range(1), ["assessment1", "assessment2"])).toEqual({ assessment1: range(1), assessment2: null });
  });
});

describe("plugin: planned number per category", () => {
  const withHours = (patch: Partial<Profile>, categories: Record<string, object> = {}): Profile => ({
    ...defaults,
    ...patch,
    categories: defaults.categories.map((c) => ({ ...c, ...(categories[c.id] ?? {}) })),
  });

  it("uses the suggestion when no own number is set, never for lesson participation", () => {
    const plan = plannedOf(withHours({ hoursPerWeek: 4 }), { track: "A-AV", term: "2026/27-1" }, "participation");
    expect(plan).toEqual({ written: range(2, 3), participation: null, assessment1: range(1, 2), assessment2: range(1) });
  });

  it("an own number or range wins over the suggestion", () => {
    const profile = withHours({ hoursPerWeek: 4 }, { written: { plannedCount: 2 }, assessment2: { plannedCount: 1, plannedMax: 2 } });
    const plan = plannedOf(profile, { track: "A-AV", term: "2026/27-1" }, "participation");
    expect(plan.written).toEqual(range(2));
    expect(plan.assessment2).toEqual(range(1, 2));
  });

  it("an inactive written category means a subject without written work", () => {
    const profile = withHours({ hoursPerWeek: 2 }, { written: { isActive: false } });
    const plan = plannedOf(profile, { track: "A", term: "2026/27-1" }, "participation");
    expect(plan).toMatchObject({ written: null, assessment1: range(1), assessment2: range(1) });
  });

  it("Anlage C: part assessments follow the planned written ones, also an own number (2 SL, so 4 TL)", () => {
    const plan = plannedOf(withHours({}, { written: { plannedCount: 2 } }), { track: "C", term: "2026/27-1" }, "participation");
    expect(plan).toMatchObject({ written: range(2), assessment1: range(2), assessment2: range(2) });
  });

  it("without hours only own numbers show", () => {
    const plan = plannedOf(withHours({}, { written: { plannedCount: 2 } }), { track: "A-AV", term: "2026/27-1" }, "participation");
    expect(plan).toEqual({ written: range(2), participation: null, assessment1: null, assessment2: null });
  });
});

describe("plugin: planned numbers as text", () => {
  it("reads a number or a range with hyphen or dash", () => {
    expect(parseRange("2")).toEqual(range(2));
    expect(parseRange(" 2–3 ")).toEqual(range(2, 3));
    expect(parseRange("2-3")).toEqual(range(2, 3));
    expect(parseRange("")).toBeNull();
  });

  it("refuses zero, a falling range and text", () => {
    for (const raw of ["0", "3-2", "zwei", "1,5"]) expect(parseRange(raw)).toBe("invalid");
  });

  it("writes a range with a dash and a single number without", () => {
    expect(formatRange(range(2, 3))).toBe("2–3");
    expect(formatRange(range(2))).toBe("2");
  });
});
