import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("plugin/styles.css", "utf8");
const source = readFileSync("plugin/src/view-lesson.ts", "utf8");

describe("plugin: excused rows show struck-through grade buttons", () => {
  it("marks the row with a state class and keeps aria-pressed on the E button", () => {
    expect(source).toContain('item.toggleClass("is-excused", marks.get(row.studentId) === "excused")');
    expect(source).toContain('"aria-pressed": String(isExcused)');
  });

  it("fades the six buttons and draws a line through each, keeping them clickable", () => {
    expect(css).toMatch(/\.classbinder-entry-row\.is-excused \.classbinder-mark-radios \.classbinder-mark\s*\{[^}]*opacity/);
    expect(css).toMatch(/\.classbinder-entry-row\.is-excused \.classbinder-mark-radios \.classbinder-mark::after\s*\{[^}]*background-color: var\(--text-muted\)/);
    expect(css).not.toMatch(/is-excused [^{:]*\.classbinder-mark\s*\{[^}]*pointer-events: none/);
  });

  it("uses Obsidian colour variables only for the strike-through", () => {
    const rule = css.match(/\.is-excused \.classbinder-mark-radios \.classbinder-mark::after\s*\{[^}]*\}/)![0];
    expect(rule).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });

  it("fades the disabled result input of an excused student in the assessment dialog", () => {
    expect(css).toMatch(/\.classbinder-result:disabled\s*\{[^}]*opacity/);
  });
});
