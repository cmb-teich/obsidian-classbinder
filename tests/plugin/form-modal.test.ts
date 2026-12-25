import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("plugin: form dialog source", () => {
  it("builds the control of every field, not only of the first", () => {
    const source = readFileSync("plugin/src/form-modal.ts", "utf8");
    // `first ??= this.addControl(...)` skips the call once `first` is set: every field after the first came out without a control.
    expect(source).not.toMatch(/\?\?=\s*this\.addControl/);
    expect(source).toMatch(/const control = this\.addControl\(/);
  });
});
