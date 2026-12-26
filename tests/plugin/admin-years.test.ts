import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { renderYears, yearsOf } from "../../plugin/src/admin-years.js";
import { renderClasses } from "../../plugin/src/admin-view.js";
import { loadStore } from "../../plugin/src/store.js";
import type { AdminContext, AdminShell } from "../../plugin/src/admin-view.js";
import { FakeEl, installGlobals, rowsIn } from "../support/fake-ui.js";
import { MemoryFiles } from "./memory-files.js";

const admin = messages.plugin.admin;

async function context(): Promise<{ ctx: AdminContext; shell: AdminShell }> {
  const store = await loadStore(MemoryFiles.fromFolder("fixtures/store", "Classbinder"), "Classbinder");
  const ctx = { store, classes: [], term: "2026/27-1", closedTerms: ["2026/27-1"], state: {} } as unknown as AdminContext;
  const shell = { closedTerms: ["2026/27-1"], setTermClosed: () => undefined } as unknown as AdminShell;
  return { ctx, shell };
}

describe("plugin: school years of the administration", () => {
  it("groups the terms by school year, the newest year first and the second half before the first", () => {
    expect(yearsOf(["2026/27-1", "2025/26-2", "2026/27-2", "2025/26-1"])).toEqual([
      { year: "2026/27", terms: ["2026/27-2", "2026/27-1"] },
      { year: "2025/26", terms: ["2025/26-2", "2025/26-1"] },
    ]);
  });

  it("shows a year with one term only, lists a term twice only once and keeps odd names as a group of their own", () => {
    expect(yearsOf(["2026/27-1", "2026/27-1"])).toEqual([{ year: "2026/27", terms: ["2026/27-1"] }]);
    expect(yearsOf(["Sommer", "2026/27-1"])).toEqual([{ year: "2026/27", terms: ["2026/27-1"] }, { year: "Sommer", terms: ["Sommer"] }]);
    expect(yearsOf([])).toEqual([]);
  });
});

describe("plugin: the area School years", () => {
  it("shows each year as a group with its terms, the switch labelled Abgeschlossen, the explanation once and one button for the next term", async () => {
    installGlobals();
    const { ctx, shell } = await context();
    const page = new FakeEl("div");
    renderYears(page as unknown as HTMLElement, shell, ctx);
    const all = page.all();
    expect(all.filter((e) => e.tag === "h4").map((e) => e.textContent)).toEqual([admin.yearGroup("2026/27")]);
    const rows = rowsIn(page);
    expect(rows.map((r) => r.label)).toEqual([messages.plugin.term("2026/27-2"), messages.plugin.term("2026/27-1")]);
    for (const row of rows) {
      const inside = row.setting.controlEl.all();
      expect(inside.some((e) => e.classes.has("classbinder-toggle-label") && e.textContent === admin.termClosedLabel)).toBe(true);
      expect(row.description).toBe("");
    }
    expect(all.filter((e) => e.textContent === admin.yearsDescription)).toHaveLength(1);
    expect(all.filter((e) => e.tag === "button" && e.all().some((c) => c.textContent === admin.nextTerm))).toHaveLength(1);
  });

  it("is where the terms and the next term live: the page Classes has neither", async () => {
    installGlobals();
    const { ctx, shell } = await context();
    const page = new FakeEl("div");
    renderClasses(page as unknown as HTMLElement, shell, ctx);
    const all = page.all();
    expect(all.some((e) => e.textContent === admin.termClosedLabel)).toBe(false);
    expect(all.some((e) => e.tag === "h4" && e.textContent === "Halbjahr")).toBe(false);
  });
});
