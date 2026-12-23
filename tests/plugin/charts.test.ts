import { describe, expect, it } from "vitest";
import { fitLabel, scaleLabelWidth } from "../../plugin/src/charts.js";

describe("plugin: labels of the category chart", () => {
  it("keeps the usual width for short labels", () => {
    expect(scaleLabelWidth(["Exams", "Participation"])).toBe(130);
    expect(scaleLabelWidth([])).toBe(130);
  });

  it("makes room for the longest label", () => {
    const long = "Partial assessment 1 (Presentation)";
    expect(scaleLabelWidth([long, "Exams"])).toBeGreaterThan(130);
    expect(scaleLabelWidth([long])).toBeGreaterThanOrEqual(long.length * 6);
  });

  it("stops growing at a maximum and shortens what does not fit", () => {
    const huge = "x".repeat(200);
    const width = scaleLabelWidth([huge]);
    expect(width).toBe(scaleLabelWidth(["y".repeat(400)]));
    const shown = fitLabel(huge, width);
    expect(shown.endsWith("…")).toBe(true);
    expect(shown.length).toBeLessThan(huge.length);
    expect(fitLabel("Exams", width)).toBe("Exams");
  });
});
