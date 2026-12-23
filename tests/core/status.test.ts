import { describe, expect, it } from "vitest";
import { entriesSchema, selectEntries } from "../../src/core/index.js";
import { withProfile } from "../support/fixtures.js";
import { calculate, codes, entry, graded } from "../support/grading.js";

const required = withProfile((p) => (p.categories[0]!.isRequired = true));

describe("T-STA status and empty values", () => {
  it("reports W07 for an empty required category and keeps calculating", () => {
    const r = calculate([graded("assessment1", 2)], required);
    expect([r.suggestedGrade, codes(r)]).toEqual([2, ["W07"]]);
  });
  it("calculates normally in the AV without written work", () => {
    expect(codes(calculate([graded("assessment1", 2)]))).toEqual([]);
  });
  it("counts a presentation as written work", () => {
    const r = calculate([graded("written", 2, { kind: "praesentation" })], required);
    expect([r.suggestedGrade, codes(r)]).toEqual([2, []]);
  });
  it("counts ungraded entries separately and reports W04 for pending work", () => {
    const ignored = ["notGraded", "excused", "pending"].map((status) => graded("assessment1", 6, { status }));
    const r = calculate([graded("participation", 2), ...ignored]);
    expect(r.total?.toString()).toBe("2");
    expect(r.excludedCounts).toEqual({ notGraded: 1, excused: 1, pending: 1 });
    expect(codes(r)).toEqual(["W04"]);
  });
  it("counts ungraded entries without value like those with one (decision 32)", () => {
    const ignored = (["notGraded", "excused"] as const).map((status) => {
      const { value: _value, ...withoutValue } = graded("assessment1", 6, { status });
      return withoutValue;
    });
    const r = calculate([graded("participation", 2), ...ignored]);
    expect([r.total?.toString(), r.excludedCounts]).toEqual(["2", { notGraded: 1, excused: 1, pending: 0 }]);
  });
  it("leaves categories without entries empty", () => {
    expect(calculate([]).categories.map((c) => c.value)).toEqual([null, null, null, null]);
  });
  it("reports W08 for entries in an inactive category", () => {
    const rules = withProfile((p) => (p.categories[2]!.isActive = false));
    const r = calculate([graded("assessment1", 6), graded("assessment2", 2)], rules);
    expect([r.total?.toString(), codes(r)]).toEqual(["2", ["W01", "W08"]]);
  });

  describe("selection by course and term", () => {
    const file = {
      term: "2026/27-1",
      entries: [
        entry({ studentId: "S02" }),
        entry({ studentId: "S01" }),
        entry({ courseId: "BY25-M" }),
        entry({ term: "2025/26-2" }),
      ],
    };
    const selection = selectEntries(file, "AX23-D", "2026/27-1");
    it("groups by student in a stable order", () => expect([...selection.byStudent.keys()]).toEqual(["S01", "S02"]));
    it("leaves out other courses", () => expect(selection.byStudent.get("S01")).toHaveLength(1));
    it("reports other terms with W05 and their number", () => {
      expect(selection.hints).toEqual([
        { code: "W05", message: "1 Eintrag aus einem anderen Zeitraum wurde nicht berücksichtigt." },
      ]);
    });
    it("knows the term per entry in the schema too", () => {
      expect(entriesSchema.safeParse({ schema: 2, ...file }).success).toBe(true);
    });
  });
});
