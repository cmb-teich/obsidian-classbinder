import { describe, expect, it } from "vitest";
import { PHONE_WIDTH, isPhoneWidth, showsEntryLine } from "../../plugin/src/view-helpers.js";

describe("isPhoneWidth", () => {
  it("is true up to the phone width and false above it", () => {
    expect(isPhoneWidth(PHONE_WIDTH)).toBe(true);
    expect(isPhoneWidth(390)).toBe(true);
    expect(isPhoneWidth(PHONE_WIDTH + 1)).toBe(false);
    expect(isPhoneWidth(820)).toBe(false);
  });

  it("is false while the width is not known yet", () => {
    expect(isPhoneWidth(0)).toBe(false);
  });
});

describe("showsEntryLine", () => {
  it("is shown for several results under an area, not for none or for exactly one", () => {
    expect([0, 1, 2, 5].map(showsEntryLine)).toEqual([false, false, true, true]);
  });
});
