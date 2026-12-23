import { describe, expect, it } from "vitest";
import { gradeTone } from "../../plugin/src/grade-tone.js";

describe("plugin: colour of a final grade", () => {
  it("shows the whole scale: 1–2 good, 3 fair, 4 weak, 5–6 poor", () => {
    expect([1, 2, 3, 4, 5, 6].map((g) => gradeTone(g, "grade", "all"))).toEqual(["good", "good", "fair", "weak", "poor", "poor"]);
  });

  it("marks only what stands out: 4 weak, 5 and 6 poor", () => {
    expect([1, 2, 3, 4, 5, 6].map((g) => gradeTone(g, "grade", "notable"))).toEqual([null, null, null, "weak", "poor", "poor"]);
  });

  it("follows the grade a number of points stands for (15–10 good, 9–7 fair, 6–4 weak, 3–0 poor)", () => {
    const tones = Array.from({ length: 16 }, (_, p) => gradeTone(15 - p, "points", "all"));
    expect(tones).toEqual([...Array(6).fill("good"), ...Array(3).fill("fair"), ...Array(3).fill("weak"), ...Array(4).fill("poor")]);
  });

  it("colours nothing when off or without a grade", () => {
    expect(gradeTone(5, "grade", "off")).toBeNull();
    expect(gradeTone(null, "grade", "all")).toBeNull();
  });
});
