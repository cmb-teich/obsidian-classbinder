import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages, type Category } from "../../src/core/index.js";
import { CellModal, type CellChanges, type CellContext } from "../../plugin/src/cell-modal.js";
import { FakeModal, installGlobals, rowsOf } from "../support/fake-ui.js";

const text = messages.plugin;

const context = (id: string, manualGrade: number | null): CellContext => ({
  scale: { unit: "grade" } as never,
  studentLabel: "KX482",
  category: { id, name: id === "participation" ? "Mitarbeit" : "Schriftliche Leistung" } as Category,
  entries: [],
  calculated: "2,3 (81 %)",
  calculatedGrade: "2,3",
  manualGrade,
  isLessonCategory: false,
  shortDate: (d) => d,
  preview: () => "",
  allowsDecimals: true,
  inputs: ["grade"],
  titleOf: (e) => (e.id === "a" ? "SL 1 · Klausur" : e.id === "b" ? "SL 2" : ""),
});

function open(ctx: CellContext, onSave: (c: CellChanges) => void = () => undefined): FakeModal {
  new CellModal({} as never, ctx, onSave).open();
  return FakeModal.opened[FakeModal.opened.length - 1]!;
}

beforeEach(() => {
  installGlobals();
  FakeModal.opened.length = 0;
});

describe("plugin: the cell of an area", () => {
  it("lets the teacher set a grade for participation, with the calculated grade and percent as the hint", () => {
    const rows = rowsOf(open(context("participation", null)));
    const own = rows.find((r) => r.label === text.cellManual.grade)!;
    expect(own.controls).toEqual(["text"]);
    expect(own.description).toContain("2,3 (81 %)");
    expect(own.setting.controlEl.all().find((e) => e.tag === "input")!.attrs.placeholder).toBe("2,3");
  });

  it("offers no own grade for written work and partial performances", () => {
    const rows = rowsOf(open(context("written", null)));
    expect(rows.map((r) => r.label)).not.toContain(text.cellManual.grade);
  });

  it("keeps an own grade that was set earlier in another area: shown, valid, and only removable", () => {
    let saved: CellChanges | undefined;
    const rows = rowsOf(open(context("written", 4), (c) => (saved = c)));
    const kept = rows.find((r) => r.label === text.cellManual.grade)!;
    expect(kept.description).toBe(text.cellManualKept);
    const input = kept.setting.controlEl.all().find((e) => e.tag === "input")!;
    expect(input.value).toBe("4");
    expect(input.attrs.disabled).toBeDefined();
    const remove = kept.setting.controlEl.all().find((e) => e.tag === "button")!;
    expect(remove.textContent).toBe(text.cellManualRemove);
    remove.listeners.get("click")![0]!({});
    const save = rowsOf(FakeModal.opened[FakeModal.opened.length - 1]!).flatMap((r) => r.setting.controlEl.all()).find((e) => e.tag === "button" && e.textContent === text.saveChanges)!;
    save.listeners.get("click")![0]!({});
    expect(saved?.manualGrade).toBeNull();
  });

  it("starts every entry with the name of its column and puts the date before the result below", () => {
    const entry = (id: string, date: string) => ({ id, studentId: "s", courseId: "c", categoryId: "written", date, scale: "percent", value: 83, status: "graded" }) as never;
    const ctx = { ...context("written", null), entries: [entry("a", "2026-11-16"), entry("b", "2026-12-14")], preview: () => "83,0 % → 2" };
    const rows = rowsOf(open(ctx)).filter((r) => r.label !== text.cellManual.grade && r.label !== "");
    expect(rows.map((r) => r.label)).toEqual(["SL 1 · Klausur", "SL 2"]);
    expect(rows.map((r) => r.description)).toEqual(["2026-11-16 · 83,0 % → 2", "2026-12-14 · 83,0 % → 2"]);
  });
});

describe("plugin: the rows of the entries stay in one line", () => {
  const css = readFileSync("plugin/styles.css", "utf8");
  it("does not wrap the controls on a desktop width, so the bin has its place in every row, and wraps on a phone", () => {
    expect(css).toMatch(/\.classbinder-entry-setting \.setting-item-control\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(css).toMatch(/@media \(max-width: 600px\)\s*\{\s*\.classbinder-entry-setting \.setting-item-control\s*\{\s*flex-wrap:\s*wrap/);
  });
});
