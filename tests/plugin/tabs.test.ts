import { describe, expect, it } from "vitest";
import { nextTab } from "../../plugin/src/tab-navigation.js";
import { areaOfPage, areasFor, firstPageOf, pageWhenAvailable, parentPage } from "../../plugin/src/admin-areas.js";

describe("nextTab", () => {
  const ids = ["grades", "admin"];
  it("moves with the arrow keys and wraps around", () => {
    expect(nextTab(ids, "grades", "ArrowRight")).toBe("admin");
    expect(nextTab(ids, "admin", "ArrowRight")).toBe("grades");
    expect(nextTab(ids, "grades", "ArrowLeft")).toBe("admin");
  });
  it("jumps to the ends with Home and End", () => {
    expect(nextTab(ids, "admin", "Home")).toBe("grades");
    expect(nextTab(ids, "grades", "End")).toBe("admin");
  });
  it("ignores other keys and unknown tabs", () => {
    expect(nextTab(ids, "grades", "Enter")).toBeNull();
    expect(nextTab(ids, "other", "ArrowRight")).toBeNull();
  });
});

describe("administration areas", () => {
  it("knows the area of every page", () => {
    expect(areaOfPage("classes")).toBe("classes");
    expect(areaOfPage("class")).toBe("classes");
    for (const page of ["grades", "subjects", "weights", "keys"] as const) expect(areaOfPage(page)).toBe("grades");
    expect(areaOfPage("print")).toBe("print");
    expect(areaOfPage("data")).toBe("data");
    expect(areaOfPage("backups")).toBe("data");
    expect(areaOfPage("about")).toBe("about");
  });
  it("opens each area on its top page", () => {
    for (const area of ["classes", "grades", "print", "data", "about"] as const) expect(firstPageOf(area)).toBe(area);
  });
  it("leads back from a sub page to the top page of its area", () => {
    expect(parentPage("class")).toBe("classes");
    for (const page of ["subjects", "weights", "keys"] as const) expect(parentPage(page)).toBe("grades");
    expect(parentPage("backups")).toBe("data");
    expect(parentPage("grades")).toBeNull();
    expect(parentPage("about")).toBeNull();
  });
  it("offers only the areas that work without a data store", () => {
    expect(areasFor(true)).toEqual(["classes", "grades", "print", "data", "about"]);
    expect(areasFor(false)).toEqual(["print", "data", "about"]);
  });
  it("falls back to the data page when the data store is missing", () => {
    expect(pageWhenAvailable("class", false)).toBe("data");
    expect(pageWhenAvailable("grades", false)).toBe("data");
    expect(pageWhenAvailable("backups", false)).toBe("data");
    expect(pageWhenAvailable("print", false)).toBe("print");
    expect(pageWhenAvailable("class", true)).toBe("class");
  });
});
