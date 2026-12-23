import { describe, expect, it } from "vitest";
import { profileSchema } from "../../src/core/index.js";
import { profile, withProfile } from "../support/fixtures.js";
import { calculate, codes, graded } from "../support/grading.js";

const all = [graded("written", 1), graded("participation", 2), graded("assessment1", 3), graded("assessment2", 4)];
const effective = (r: ReturnType<typeof calculate>) => r.categories.map((c) => c.effectiveWeight?.toString() ?? null);

describe("T-GEW weights", () => {
  it("calculates 50/20/20/10", () => {
    const r = calculate(all);
    expect(r.total?.toString()).toBe("19/10");
    expect(effective(r)).toEqual(["50", "20", "20", "10"]);
    expect(codes(r)).toEqual([]);
  });
  it.each([
    ["one", all.slice(0, 3), "5/3"],
    ["two", all.slice(0, 2), "9/7"],
    ["three", all.slice(1, 2), "2"],
  ])("renormalises with %s empty categories", (_n, entries, total) => {
    expect(calculate(entries).total?.toString()).toBe(total);
  });
  it("keeps weight 0 visible but without influence", () => {
    const r = calculate(all, withProfile((p) => (p.categories[3]!.weight = 0)));
    expect(r.categories[3]!.value?.toString()).toBe("4");
    expect(r.total?.toString()).toBe("5/3");
  });
  it.each([[40, 90, "2"], [80, 130, "22/13"]])("normalises a written weight of %i (sum %i) and reports W01", (weight, _sum, total) => {
    const r = calculate(all, withProfile((p) => (p.categories[0]!.weight = weight)));
    expect(codes(r)).toEqual(["W01"]);
    expect(r.total?.toString()).toBe(total);
  });
  it("yields no value and W02 if all weights are 0", () => {
    const r = calculate(all, withProfile((p) => p.categories.forEach((c) => (c.weight = 0))));
    expect([r.total, r.suggestedGrade]).toEqual([null, null]);
    expect(codes(r)).toContain("W02");
  });
  it("rejects a negative weight in the schema", () => {
    const p = profile();
    p.categories[0]!.weight = -1;
    expect(profileSchema.safeParse(p).success).toBe(false);
  });
  it("counts an entry with weight 2 twice", () => {
    expect(calculate([graded("assessment1", 1, { weight: 2 }), graded("assessment1", 4)]).total?.toString()).toBe("2");
  });
});

describe("previous term", () => {
  it("reports the share in mode share", () => {
    const { previousTerm } = calculate(all, profile(), 2);
    expect(previousTerm).toMatchObject({ grade: 2, path: "included" });
    expect(previousTerm?.share.toString()).toBe("20");
  });
  it("derives the share from the counting weights in mode weight", () => {
    const rules = withProfile((p) => (p.previousTerm.mode = "weight"));
    const r = calculate(all.slice(1, 2), rules, 4);
    expect([r.total?.toString(), r.previousTerm?.share.toString()]).toEqual(["3", "50"]);
  });
  it("reports W03 if only the previous term exists", () => {
    const r = calculate([], profile(), 3);
    expect(r.total).toBeNull();
    expect(codes(r)).toEqual(["W03"]);
  });
  it("still shows the previous term with W03, counting with 0 % (decision 24)", () => {
    const { previousTerm } = calculate([], profile(), 3);
    expect(previousTerm).toMatchObject({ grade: 3, path: "excluded", variants: null });
    expect(previousTerm?.share.toString()).toBe("0");
  });
  it("lets a lenient term take the excluded path for equal grades", () => {
    const rules = withProfile((p) => (p.previousTerm.isLenient = true));
    const r = calculate([graded("assessment1", 2)], rules, 2);
    expect(r.previousTerm?.path).toBe("excluded");
    expect(r.previousTerm?.variants?.included.total.toString()).toBe("2");
  });
});
