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

describe("plugin: excused toggle in 'Grade lesson'", () => {
  const view = readFileSync("plugin/src/view.ts", "utf8");
  const css = readFileSync("plugin/styles.css", "utf8");
  const lesson = view.slice(view.indexOf("rows.forEach((row, index) => {\n      const item = list.createDiv({ cls: \"classbinder-entry-row\", attr: { role: \"listitem\", tabindex"), view.indexOf("private lessonRemark("));
  it("has a toggle button E instead of the ··· menu and the text badge", () => {
    expect(lesson).toContain("classbinder-mark-excused");
    // The letter, not the word: the same E as the key and the box on the printed list.
    expect(lesson).toContain("text: text.participationList.excused");
    expect(messages.plugin.participationList.excused).toBe("E");
    expect(inLanguage("en", () => messages.plugin.participationList.excused)).toBe("E");
    expect(lesson).toContain('"aria-pressed"');
    expect(lesson).not.toContain("new Menu()");
    expect(lesson).not.toContain("classbinder-badge");
    expect(lesson).not.toContain("more-horizontal");
  });
  it("still removes a grade by clicking it again and sets or lifts the excuse through setMark", () => {
    expect(lesson).toContain("isChosen ? null : mark");
    expect(lesson).toContain('current === "excused" ? null : "excused"');
  });
  it("names the toggle with the key in both languages", () => {
    const t = messages.plugin;
    expect(t.excusedToggle(false)).toBe("Entschuldigt (Taste E)");
    expect(t.excusedToggle(true)).toBe("Entschuldigung zurücknehmen (Taste E)");
    expect(inLanguage("en", () => t.excusedToggle(false))).toBe("Excused (key E)");
    expect(inLanguage("en", () => t.excusedToggle(true))).toBe("Take back excuse (key E)");
  });
  it("styles it with an outline instead of a grey fill and with the accent when active", () => {
    expect(css).toMatch(/\.classbinder-mark-excused \{[^}]*background: transparent/);
    expect(css).toMatch(/\.classbinder-mark-excused\.is-active \{[^}]*--interactive-accent/);
  });
});

describe("plugin: printer and window buttons in conversation view and Grade lesson", () => {
  const conversation = readFileSync("plugin/src/conversation-view.ts", "utf8");
  const view = readFileSync("plugin/src/view.ts", "utf8");
  it("shows printer and own window as grey square icon buttons next to the note button", () => {
    expect(conversation).toContain('"printer", () => this.source()?.exportSheet(sheet.studentId), { square: true }');
    expect(conversation).toContain('"picture-in-picture-2"');
    expect(conversation).toMatch(/\}, \{ square: true \}\);/);
  });
  it("shows the printer in Grade lesson as a square icon button, with no Print / PDF text button anywhere", () => {
    expect(view).toContain('icon: "printer", square: true, onClick: () => this.openPrint("list-lesson")');
    expect(conversation + view).not.toMatch(/c\.pdf|participationList\.lessonButton/);
  });
});
