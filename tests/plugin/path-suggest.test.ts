import { describe, expect, it } from "vitest";
import { moveSelection, opensList, suggestedEntries } from "../../plugin/src/path-suggest-logic.js";

const folders = ["Classbinder", "Classbinder/Daten", "Schlüssel"];

describe("the suggestions of a path field", () => {
  it("offers everything while the user has not typed", () => {
    expect(suggestedEntries(folders, "Classbinder/Ausdrucke", true)).toEqual(folders);
  });
  it("offers what contains the text once the user types, whatever the case", () => {
    expect(suggestedEntries(folders, "daten", false)).toEqual(["Classbinder/Daten"]);
  });
  it("offers nothing for a path typed from the root or the home folder", () => {
    expect(suggestedEntries(folders, "/Users/x", true)).toEqual([]);
    expect(suggestedEntries(folders, "~/x", false)).toEqual([]);
  });
  it("moves the selection and stops at both ends", () => {
    expect(moveSelection(0, 1, 3)).toBe(1);
    expect(moveSelection(2, 1, 3)).toBe(2);
    expect(moveSelection(0, -1, 3)).toBe(0);
    expect(moveSelection(-1, 1, 0)).toBe(-1);
  });
  it("opens on a click, typing or arrow down, but not on a bare focus", () => {
    expect(opensList("click")).toBe(true);
    expect(opensList("type")).toBe(true);
    expect(opensList("arrow-down")).toBe(true);
    expect(opensList("focus")).toBe(false);
  });
});
