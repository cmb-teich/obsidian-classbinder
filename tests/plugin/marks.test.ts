import { describe, expect, it } from "vitest";
import { GRADE_SCALE, POINT_SCALE } from "../../src/core/index.js";
import { courseScale, inputScalesOf, isCategoryMark, isWholeMark, markIndex, marksOf, previewOf, rangeOf, resultOf } from "../../plugin/src/marks.js";
import { gradeKey as gradeKeyFixture } from "../support/fixtures.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";

describe("plugin: marks of the grade system (grades 1 to 6, points 15 to 0)", () => {
  it("lists the marks best first", () => {
    expect(marksOf(GRADE_SCALE)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(marksOf(POINT_SCALE)).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect([markIndex(GRADE_SCALE, 1), markIndex(GRADE_SCALE, 6), markIndex(POINT_SCALE, 15), markIndex(POINT_SCALE, 0)]).toEqual([0, 5, 0, 15]);
  });
  it("checks whole marks and set category values", () => {
    expect([isWholeMark(GRADE_SCALE, 0), isWholeMark(GRADE_SCALE, 6), isWholeMark(POINT_SCALE, 0), isWholeMark(POINT_SCALE, 15), isWholeMark(POINT_SCALE, 16)]).toEqual([false, true, true, true, false]);
    expect([isCategoryMark(GRADE_SCALE, 2.3), isCategoryMark(GRADE_SCALE, 6.1), isCategoryMark(POINT_SCALE, 12.5), isCategoryMark(POINT_SCALE, 12.25)]).toEqual([true, false, true, false]);
  });

  it("takes the scale from the course's grade key", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", "Classbinder");
    const store = await loadStore(files, "Classbinder");
    const data = await loadCourse(files, store, "AX23-D");
    expect(courseScale(store, data)).toEqual(GRADE_SCALE);
  });
});

describe("plugin: what an assessment accepts (part assessments are not whole grades)", () => {
  it("offers Notenpunkte only in a course with points", () => {
    expect(inputScalesOf(GRADE_SCALE)).toEqual(["points", "percent", "grade"]);
    expect(inputScalesOf(POINT_SCALE)).toEqual(["points", "percent", "mark", "grade"]);
  });
  it("takes points up to the maximum and percent up to 100", () => {
    expect([resultOf("29,5", "points", 50, false), resultOf("51", "points", 50, false)]).toEqual([29.5, null]);
    expect([resultOf("100", "percent", undefined, false), resultOf("-1", "percent", undefined, false)]).toEqual([100, null]);
  });
  it("takes a grade with one decimal where the profile allows it, else whole grades", () => {
    expect([resultOf("2,3", "grade", undefined, true), resultOf("2,35", "grade", undefined, true), resultOf("2,3", "grade", undefined, false)]).toEqual([2.3, null, null]);
    expect([resultOf("6", "grade", undefined, false), resultOf("0,9", "grade", undefined, true), resultOf("", "grade", undefined, true)]).toEqual([6, null, null]);
  });
  it("takes Notenpunkte 0 to 15, with one decimal where allowed", () => {
    expect([resultOf("0", "mark", undefined, false), resultOf("15", "mark", undefined, false), resultOf("16", "mark", undefined, false)]).toEqual([0, 15, null]);
    expect([resultOf("10,5", "mark", undefined, true), resultOf("10,5", "mark", undefined, false)]).toEqual([10.5, null]);
  });
});

describe("plugin: preview and range of a result", () => {
  const keys = (id: "anlage-b-c" | "anlage-d-q") => gradeKeyFixture(id);
  it("shows what a result gives in the course", () => {
    expect(previewOf(2.3, "grade", undefined, keys("anlage-d-q"))).toBe("2,3 → 10,1 P.");
    expect(previewOf(2.3, "grade", undefined, keys("anlage-b-c"))).toBe("Note 2,3");
    expect(previewOf(11, "mark", undefined, keys("anlage-d-q"))).toBe("11 Punkte");
    expect(previewOf(37, "points", 50, keys("anlage-d-q"))).toBe("74,0 % → 10");
  });
  it("names the allowed range", () => {
    expect(rangeOf("grade", undefined, true)).toMatch(/einer Nachkommastelle/);
    expect(rangeOf("grade", undefined, false)).toBe("Erlaubt: ganze Noten 1 bis 6");
    expect(rangeOf("mark", undefined, false)).toBe("Erlaubt: ganze Notenpunkte 0 bis 15");
    expect(rangeOf("points", 40, false)).toBe("Erlaubt: 0 bis 40 Punkte");
  });
});
