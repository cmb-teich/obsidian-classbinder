import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE_LABELS, gradeKeySchema, gradeLabelsSchema, labelOf, settingsSchema, type GradeKey } from "../../src/core/index.js";

const key = (name: string) => JSON.parse(readFileSync(`fixtures/grade-keys/${name}.json`, "utf8")) as Record<string, unknown>;

/** The texts the point keys carried in 1.4 and in the first previews of 1.5; only 4 points changed (APO-BK Anlage D § 11, APO-GOSt § 16: "schwach ausreichend"). */
const POINT_TEXTS = [
  "ungenügend", "mangelhaft minus", "mangelhaft", "mangelhaft plus",
  "schwach ausreichend", "ausreichend", "ausreichend plus",
  "befriedigend minus", "befriedigend", "befriedigend plus",
  "gut minus", "gut", "gut plus",
  "sehr gut minus", "sehr gut", "sehr gut plus",
];

describe("labels of the grades 1 to 6 are set once", () => {
  it("the default is the usual wording", () => {
    expect(DEFAULT_GRADE_LABELS).toEqual({ 1: "sehr gut", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" });
  });

  it("points take the label of their grade with plus, nothing or minus: the default gives exactly the old texts", () => {
    const points = gradeKeySchema.parse(key("anlage-d-q"));
    expect(Array.from({ length: 16 }, (_, p) => labelOf(p, points, DEFAULT_GRADE_LABELS))).toEqual(POINT_TEXTS);
  });

  it("own labels reach the grades and the points", () => {
    const own = { ...DEFAULT_GRADE_LABELS, 2: "gute Leistung" };
    expect(labelOf(2, gradeKeySchema.parse(key("anlage-a")), own)).toBe("gute Leistung");
    expect(labelOf(11, gradeKeySchema.parse(key("anlage-d-q")), own)).toBe("gute Leistung");
    expect(labelOf(12, gradeKeySchema.parse(key("anlage-d-q")), own)).toBe("gute Leistung plus");
    expect(labelOf(null, gradeKeySchema.parse(key("anlage-a")), own)).toBeNull();
    // 4 points are their own step "schwach ausreichend", built from the name of the grade 4
    expect(labelOf(4, gradeKeySchema.parse(key("anlage-d-q")), { ...own, 4: "genügend" })).toBe("schwach genügend");
    expect(labelOf(5, gradeKeySchema.parse(key("anlage-d-q")), { ...own, 4: "genügend" })).toBe("genügend");
  });

  it("a key has no labels; a file with labels (1.4, preview) is read and the labels are dropped", () => {
    const withLabels = { ...key("anlage-a"), labels: { 1: "x", 2: "y", 3: "z", 4: "a", 5: "b", 6: "c" } };
    const parsed = gradeKeySchema.parse(withLabels) as GradeKey;
    expect(parsed).not.toHaveProperty("labels");
    expect(key("anlage-a")).not.toHaveProperty("labels");
  });

  it("the settings may hold the six labels; each must be filled", () => {
    expect(gradeLabelsSchema.safeParse({ ...DEFAULT_GRADE_LABELS, 3: "" }).success).toBe(false);
    expect(gradeLabelsSchema.safeParse({ 1: "a" }).success).toBe(false);
    const base = { schema: 3, defaults: JSON.parse(readFileSync("fixtures/store/settings.json", "utf8")).defaults };
    expect(settingsSchema.safeParse({ ...base, gradeLabels: DEFAULT_GRADE_LABELS }).success).toBe(true);
  });
});
