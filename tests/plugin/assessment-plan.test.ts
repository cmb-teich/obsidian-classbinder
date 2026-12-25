import { describe, expect, it } from "vitest";
import { formatRange, parseRange, plannedOf } from "../../plugin/src/assessment-plan.js";
import { profileSchema, type Profile } from "../../src/core/index.js";
import { read } from "../support/fixtures.js";

const defaults = profileSchema.parse(JSON.parse(read("fixtures/store/settings.json")).defaults);
const range = (min: number, max = min) => ({ min, max });

describe("plugin: planned number per category", () => {
  const withNumbers = (categories: Record<string, object> = {}): Profile => ({
    ...defaults,
    categories: defaults.categories.map((c) => ({ ...c, ...(categories[c.id] ?? {}) })),
  });

  it("shows only the numbers the teacher set, never for lesson participation", () => {
    const plan = plannedOf(withNumbers({ written: { plannedCount: 2 }, assessment2: { plannedCount: 1, plannedMax: 2 }, participation: { plannedCount: 5 } }), "participation");
    expect(plan).toEqual({ written: range(2), participation: null, assessment1: null, assessment2: range(1, 2) });
  });

  it("suggests nothing, whatever the hours per week", () => {
    expect(plannedOf({ ...withNumbers(), hoursPerWeek: 4 }, "participation")).toEqual({ written: null, participation: null, assessment1: null, assessment2: null });
  });

  it("an inactive category has no plan", () => {
    expect(plannedOf(withNumbers({ written: { isActive: false, plannedCount: 2 } }), "participation").written).toBeNull();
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
