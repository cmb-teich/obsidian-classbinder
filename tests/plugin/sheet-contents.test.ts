import { describe, expect, it } from "vitest";
import { DEFAULT_SHEET_CONTENTS } from "../../plugin/src/data-sheet.js";
import { contentsField, parseContents } from "../../plugin/src/sheet-contents.js";

describe("plugin: choosing the sheet contents", () => {
  it("prefills the default and reads the choice back", () => {
    const field = contentsField(DEFAULT_SHEET_CONTENTS);
    expect(field.value.split("\n")).toEqual(["assessments", "participationTrend", "calculation"]);
    expect(parseContents(field.value)).toEqual(DEFAULT_SHEET_CONTENTS);
    expect(parseContents("remarks")).toEqual({ assessments: false, participationTrend: false, calculation: false, remarks: true, courseAverage: false });
  });

  it("never offers the notes", () => {
    expect(contentsField(DEFAULT_SHEET_CONTENTS).options!.map(([k]) => k)).not.toContain("notes");
  });
});
