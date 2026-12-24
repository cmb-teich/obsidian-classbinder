import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inLanguage, messages } from "../../src/core/index.js";

describe("plugin: print button in the head bars", () => {
  it("names the printer icon for print and PDF in both languages", () => {
    expect(messages.plugin.printDialog.iconLabel).toBe("Drucken oder als PDF speichern");
    expect(inLanguage("en", () => messages.plugin.printDialog.iconLabel)).toBe("Print or save as PDF");
  });
});

describe("plugin: printer and eye as single grey buttons", () => {
  const view = readFileSync("plugin/src/view.ts", "utf8");
  const css = readFileSync("plugin/styles.css", "utf8");
  it("builds both as square buttons, not flat icons, and the eye shows hidden names as pressed", () => {
    expect(view).toContain('icon: "printer", square: true');
    expect(view).toMatch(/icon: showNames \? "eye-off" : "eye",\s*square: true,\s*pressed: !showNames/);
  });
  it("styles the square button with theme variables only", () => {
    const rule = css.match(/\.classbinder-button\.classbinder-button-square \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("aspect-ratio: 1");
    expect(rule).not.toMatch(/#[0-9a-f]{3,6}|rgb/i);
  });
  it("shows the printer in the person panel as a square icon next to the conversation view", () => {
    expect(view).toContain('label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => this.exportDataSheets');
  });
});
