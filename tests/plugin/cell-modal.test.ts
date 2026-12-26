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
});
