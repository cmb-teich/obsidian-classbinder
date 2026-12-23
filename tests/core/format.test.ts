import { describe, expect, it } from "vitest";
import { Fraction } from "../../src/core/index.js";
import { formatFraction, formatNumber, formatShare } from "../../src/core/report/format.js";

describe("German display", () => {
  it("uses a comma and two places for averages", () => expect(formatFraction(Fraction.of(49, 15))).toBe("3,27"));
  it("drops needless zeros in shares", () => {
    expect([50, 10, 0, 100].map((n) => formatShare(Fraction.of(n)))).toEqual(["50", "10", "0", "100"]);
    expect(formatShare(Fraction.of(41, 2))).toBe("20,5");
    expect(formatShare(Fraction.of(200, 3))).toBe("66,67");
  });
  it("shows numbers from files with a comma", () => expect(formatNumber(37.5)).toBe("37,5"));
});
