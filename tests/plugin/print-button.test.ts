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

describe("plugin: archive button replaces the ··· menu of the grade table", () => {
  const view = readFileSync("plugin/src/view.ts", "utf8");
  const css = readFileSync("plugin/styles.css", "utf8");
  const bar = view.slice(view.indexOf("private renderToolbar"), view.indexOf("private renderTable"));
  it("has no ··· menu and no overflow class in the head bar", () => {
    expect(bar).not.toContain("new Menu()");
    expect(bar).not.toContain("more-horizontal");
    expect(bar).not.toContain("classbinder-overflow");
    expect(css).not.toContain("classbinder-overflow");
  });
  it("puts printer, eye and archive in this order as square buttons", () => {
    const order = ["this.printButton(", "icon: showNames", 'isClosed ? "archive-restore" : "archive"'].map((s) => bar.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("asks before closing a term and says how to undo it", () => {
    expect(bar).toContain("new ConfirmModal(");
    expect(messages.plugin.closeTermLines("1. Halbjahr 2026/27").join(" ")).toContain("wieder offen");
    expect(inLanguage("en", () => messages.plugin.closeTermLines("Term 1").join(" "))).toContain("open again");
  });
  it("keeps the previous-term action as an icon in the column head with the old text", () => {
    expect(view).toContain("text.previous.includeBetter(better)");
    expect(view).toContain('"trending-up"');
    expect(view).not.toMatch(/menu\.addItem[^\n]*includeBetter/);
  });
});
