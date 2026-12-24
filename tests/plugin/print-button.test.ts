import { describe, expect, it } from "vitest";
import { inLanguage, messages } from "../../src/core/index.js";

describe("plugin: print button in the head bars", () => {
  it("names the printer icon for print and PDF in both languages", () => {
    expect(messages.plugin.printDialog.iconLabel).toBe("Drucken oder als PDF speichern");
    expect(inLanguage("en", () => messages.plugin.printDialog.iconLabel)).toBe("Print or save as PDF");
  });
});
