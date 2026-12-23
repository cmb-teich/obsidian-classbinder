import { describe, expect, it } from "vitest";
import { nextTab } from "../../plugin/src/tab-navigation.js";
import { areaOfPage, areasFor, firstPageOf, pagesOf, pageWhenAvailable } from "../../plugin/src/admin-areas.js";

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
    expect(areaOfPage("class")).toBe("classes");
    for (const page of ["subjects", "weights", "keys", "display"] as const) expect(areaOfPage(page)).toBe("grades");
    expect(areaOfPage("print")).toBe("print");
    expect(areaOfPage("data")).toBe("data");
    expect(areaOfPage("backups")).toBe("data");
    expect(areaOfPage("about")).toBe("about");
  });
  it("opens each area on its first page", () => {
    expect(firstPageOf("classes")).toBe("class");
    expect(firstPageOf("grades")).toBe("subjects");
    expect(firstPageOf("data")).toBe("data");
  });
  it("lists the pages of an area", () => {
    expect(pagesOf("grades")).toEqual(["subjects", "weights", "keys", "display"]);
    expect(pagesOf("data")).toEqual(["data", "backups"]);
    expect(pagesOf("print")).toEqual([]);
  });
  it("offers only the areas that work without a data store", () => {
    expect(areasFor(true)).toEqual(["classes", "grades", "print", "data", "about"]);
    expect(areasFor(false)).toEqual(["print", "data", "about"]);
  });
  it("falls back to the storage page when the data store is missing", () => {
    expect(pageWhenAvailable("class", false)).toBe("data");
    expect(pageWhenAvailable("backups", false)).toBe("data");
    expect(pageWhenAvailable("print", false)).toBe("print");
    expect(pageWhenAvailable("class", true)).toBe("class");
  });
});
