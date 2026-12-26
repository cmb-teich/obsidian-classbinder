import { describe, expect, it } from "vitest";
import { nextTab } from "../../plugin/src/tab-navigation.js";
import { areaOfPage, areasFor, firstPageOf, openingPage, pageWhenAvailable, parentPage } from "../../plugin/src/admin-areas.js";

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
    expect(areaOfPage("grades")).toBe("grades");
    expect(areaOfPage("subjects")).toBe("subjects");
    expect(areaOfPage("years")).toBe("years");
    expect(areaOfPage("print")).toBe("print");
    expect(areaOfPage("data")).toBe("data");
    expect(areaOfPage("backup")).toBe("backup");
    expect(areaOfPage("about")).toBe("about");
  });
  it("opens each area on its top page", () => {
    for (const area of ["grades", "subjects", "classes", "years", "print", "data", "backup", "about"] as const) expect(firstPageOf(area)).toBe(area);
  });
  it("leads back from a sub page to the top page of its area", () => {
    expect(parentPage("class")).toBe("classes");
    expect(parentPage("grades")).toBeNull();
    expect(parentPage("about")).toBeNull();
  });
  it("offers only the areas that work without a data store", () => {
    expect(areasFor(true)).toEqual(["grades", "subjects", "classes", "years", "print", "data", "backup", "about"]);
    expect(areasFor(false)).toEqual(["print", "data", "about"]);
  });
  it("falls back to the data page when the data store is missing", () => {
    expect(pageWhenAvailable("class", false)).toBe("data");
    expect(pageWhenAvailable("grades", false)).toBe("data");
    expect(pageWhenAvailable("subjects", false)).toBe("data");
    expect(pageWhenAvailable("backup", false)).toBe("data");
    expect(pageWhenAvailable("years", false)).toBe("data");
    expect(pageWhenAvailable("print", false)).toBe("print");
    expect(pageWhenAvailable("class", true)).toBe("class");
  });

  it("opens on the classes once there are some, else on the next page that is needed", () => {
    expect(openingPage("class", { classes: 2, subjects: 0 })).toBe("class");
    expect(openingPage("class", { classes: 0, subjects: 3 })).toBe("class");
    expect(openingPage("class", { classes: 0, subjects: 0 })).toBe("subjects");
    // a page the user chose before stays
    expect(openingPage("grades", { classes: 0, subjects: 0 })).toBe("grades");
  });
});
