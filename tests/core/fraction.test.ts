import { describe, expect, it } from "vitest";
import { Fraction } from "../../src/core/index.js";

const f = (n: number, d = 1) => Fraction.of(n, d);
const pair = (x: Fraction) => [x.numerator, x.denominator];

describe("Fraction", () => {
  it("normalises the sign and reduces", () => {
    expect(pair(f(6, 4))).toEqual([3n, 2n]);
    expect(pair(f(1, -2))).toEqual([-1n, 2n]);
    expect(pair(f(0, 7))).toEqual([0n, 1n]);
  });
  it("rejects denominator 0 and non-integer arguments", () => {
    expect(() => f(1, 0)).toThrow(RangeError);
    expect(() => f(1.5)).toThrow(RangeError);
  });
  it("reads JSON numbers exactly as decimals", () => {
    expect(pair(Fraction.fromNumber(89.99))).toEqual([8999n, 100n]);
    expect(pair(Fraction.fromNumber(74.5))).toEqual([149n, 2n]);
    expect(pair(Fraction.fromNumber(1e-7))).toEqual([1n, 10_000_000n]);
    expect(() => Fraction.fromNumber(Number.NaN)).toThrow(RangeError);
  });
  it("calculates exactly", () => {
    expect(pair(Fraction.fromNumber(0.1).plus(Fraction.fromNumber(0.2)))).toEqual([3n, 10n]);
    expect(pair(f(7, 3).minus(f(1, 3)))).toEqual([2n, 1n]);
    expect(pair(f(2, 3).times(f(9, 4)))).toEqual([3n, 2n]);
    expect(pair(f(1, 2).dividedBy(f(1, 4)))).toEqual([2n, 1n]);
    expect(() => f(1).dividedBy(f(0))).toThrow(RangeError);
  });
  it("compares", () => {
    expect(f(49, 20).compare(f(5, 2))).toBe(-1);
    expect(f(5, 2).compare(f(10, 4))).toBe(0);
    expect(f(51, 20).compare(f(5, 2))).toBe(1);
  });
  it("floors and ceils, also negative values", () => {
    expect([f(5, 2).floor(), f(5, 2).ceil()]).toEqual([2n, 3n]);
    expect([f(-5, 2).floor(), f(-5, 2).ceil()]).toEqual([-3n, -2n]);
    expect([f(4).floor(), f(4).ceil()]).toEqual([4n, 4n]);
  });
  it("rounds commercially to n places", () => {
    expect(pair(f(49, 20).round(1))).toEqual([5n, 2n]);
    expect(pair(f(-49, 20).round(1))).toEqual([-5n, 2n]);
    expect(pair(f(7, 3).round(2))).toEqual([233n, 100n]);
  });
  it("truncates to n places", () => {
    expect(pair(f(59999, 10000).truncate(1))).toEqual([59n, 10n]);
    expect(pair(f(7, 3).truncate(1))).toEqual([23n, 10n]);
  });
  it("renders as a decimal", () => {
    expect(f(27, 10).toDecimal(1)).toBe("2.7");
    expect(f(7, 3).toDecimal(2)).toBe("2.33");
    expect(f(1).toDecimal(1)).toBe("1.0");
    expect(f(-1, 20).toDecimal(1)).toBe("-0.1");
    expect(f(5, 2).toDecimal(0)).toBe("3");
    expect(f(13, 5).toString()).toBe("13/5");
    expect(f(3).toString()).toBe("3");
  });
  it("yields exactly 5/2 for 1000 entries", () => {
    let total = f(0);
    for (let i = 0; i < 1000; i++) total = total.plus(f(i % 2 === 0 ? 2 : 3));
    expect(pair(total.dividedBy(f(1000)))).toEqual([5n, 2n]);
  });
});
