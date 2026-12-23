import { describe, expect, it } from "vitest";
import { upgradeKeyIds } from "../../plugin/src/legacy-ids.js";

describe("plugin: grade key IDs of older stores", () => {
  it("renames every reference to a former key ID, at any depth", () => {
    const settings = { defaults: { gradeKeyId: "cmb-b-c" }, courses: { X: { gradeKeyId: "cmb-a" } }, trackGradeKeys: { "D-Q": "cmb-d-q", A: "own-1" } };
    expect(upgradeKeyIds(settings, false)).toEqual({
      defaults: { gradeKeyId: "anlage-b-c" },
      courses: { X: { gradeKeyId: "anlage-a" } },
      trackGradeKeys: { "D-Q": "anlage-d-q", A: "own-1" },
    });
    expect(upgradeKeyIds({ entries: [{ id: "e1", gradeKeyId: "cmb-a" }] }, false)).toEqual({ entries: [{ id: "e1", gradeKeyId: "anlage-a" }] });
  });

  it("renames the ID of a stored key only in a grade key file, and leaves everything else as it is", () => {
    expect(upgradeKeyIds({ id: "cmb-a", name: "Anlage A" }, true)).toEqual({ id: "anlage-a", name: "Anlage A" });
    expect(upgradeKeyIds({ id: "cmb-a", note: "cmb-a" }, false)).toEqual({ id: "cmb-a", note: "cmb-a" });
    expect(upgradeKeyIds([1, "x", null], false)).toEqual([1, "x", null]);
  });
});
