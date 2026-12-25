import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE_LABELS, settingsSchema } from "../../src/core/index.js";
import { gradeLabelsOf, labelsFromForm, withGradeLabels } from "../../plugin/src/grade-labels.js";
import { readFileSync } from "node:fs";

const settings = settingsSchema.parse({ schema: 3, defaults: JSON.parse(readFileSync("fixtures/store/settings.json", "utf8")).defaults });
const form = (over: Record<string, string> = {}) => ({ "label:1": "sehr gut", "label:2": "gut", "label:3": "befriedigend", "label:4": "ausreichend", "label:5": "mangelhaft", "label:6": "ungenügend", ...over });

describe("plugin: the names of the grades", () => {
  it("without a setting the usual wording applies", () => {
    expect(gradeLabelsOf(settings)).toEqual(DEFAULT_GRADE_LABELS);
  });

  it("reads the form; an empty name is refused at its field", () => {
    expect(labelsFromForm(form({ "label:2": " gute Leistung " }))).toEqual({ ...DEFAULT_GRADE_LABELS, 2: "gute Leistung" });
    expect(labelsFromForm(form({ "label:4": "  " }))).toMatchObject({ field: "label:4", message: expect.any(String) });
  });

  it("stores the names only where they differ from the usual wording", () => {
    const own = withGradeLabels(settings, { ...DEFAULT_GRADE_LABELS, 1: "Spitze" });
    expect(own.gradeLabels?.[1]).toBe("Spitze");
    expect(settingsSchema.safeParse(own).success).toBe(true);
    expect(withGradeLabels(own, DEFAULT_GRADE_LABELS)).not.toHaveProperty("gradeLabels");
  });
});
