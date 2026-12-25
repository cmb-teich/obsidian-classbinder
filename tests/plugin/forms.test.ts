import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { assignSubjectForm } from "../../plugin/src/admin-subjects.js";
import { addClass, editClass } from "../../plugin/src/admin-class-forms.js";
import { keyForm } from "../../plugin/src/admin-keys.js";
import { weightsForm } from "../../plugin/src/admin-weights.js";
import { newStoreFiles } from "../../plugin/src/store-setup.js";
import { loadStore } from "../../plugin/src/store.js";
import type { AdminContext } from "../../plugin/src/admin-view.js";
import { FakeModal, installGlobals, optionsOf, rowsOf } from "../support/fake-ui.js";
import { MemoryFiles } from "./memory-files.js";

const admin = messages.plugin.admin;

async function context(): Promise<AdminContext> {
  const files = new MemoryFiles();
  for (const f of newStoreFiles("noten")) await files.write(f.path, f.content);
  const store = await loadStore(files, "noten");
  store.courses.courses.push({ id: "IH26-M", className: "IH26", subject: "M", term: "2026/27-1", gradeKeyId: "anlage-a" } as never);
  store.subjects.subjects.push({ code: "M", name: "Mathematik" } as never);
  return {
    app: {},
    store,
    classes: [{ name: "IH26", info: { gradeKeyId: "anlage-a" }, members: [] }],
    closedTerms: [],
    term: "2026/27-1",
    write: async () => undefined,
  } as unknown as AdminContext;
}

const lastForm = () => FakeModal.opened[FakeModal.opened.length - 1]!;

beforeEach(() => {
  installGlobals();
  FakeModal.opened.length = 0;
});

describe("plugin: the forms of the administration build every field with its control", () => {
  it("class: name, key, subjects, further subjects, in this order", async () => {
    addClass(await context());
    const rows = rowsOf(lastForm());
    expect(rows.map((r) => r.label)).toEqual([admin.className, admin.classKey, admin.classSubjects, admin.classNewSubjects, ""]);
    expect(rows.slice(0, 2).map((r) => r.controls)).toEqual([["text"], ["select"]]);
    expect(rows[2]!.controls.every((c) => c === "checkbox")).toBe(true);
    expect(rows[3]!.controls).toEqual(["text"]);
  });

  it("subject: key (like the class first), warning, written subject, planned counts", async () => {
    const ctx = await context();
    weightsForm(ctx, ctx.store.courses.courses[0]!);
    const rows = rowsOf(lastForm());
    const key = rows.find((r) => r.label === admin.subjectKey)!;
    expect(key.controls).toEqual(["select"]);
    const select = key.setting.controlEl.all().find((e) => e.tag === "select")!;
    expect(optionsOf(select)[0]![1]).toContain(admin.sameAsClassNamed("Anlage A"));
    expect(select.value).toBe("@class");
    for (const row of rows.filter((r) => r.label !== "")) expect(row.controls.length, row.label).toBeGreaterThan(0);
    expect(rows.map((r) => r.label)).toContain(admin.writtenRequired);
    expect(rows.map((r) => r.label)).toContain(admin.writtenSubject);
  });

  it("class settings: key and scope", async () => {
    const ctx = await context();
    editClass(ctx, ctx.classes[0]!);
    const rows = rowsOf(lastForm()).filter((r) => r.label !== "");
    expect(rows.map((r) => r.controls)).toEqual([["select"], ["select"]]);
  });

  it("assign a subject: subject and term", async () => {
    const ctx = await context();
    assignSubjectForm(ctx, ctx.classes[0]!);
    const rows = rowsOf(lastForm()).filter((r) => r.label !== "");
    expect(rows.map((r) => r.controls)).toEqual([["select"], ["select"]]);
  });

  it("grading key: name, limits, labels, calculation, half points", async () => {
    const ctx = await context();
    keyForm(ctx, ctx.store.gradeKeys.find((k) => k.id === "anlage-a")!);
    const rows = rowsOf(lastForm()).filter((r) => r.label !== "");
    expect(rows[0]!.label).toBe(admin.keyName);
    for (const row of rows) expect(row.controls.length, row.label).toBeGreaterThan(0);
    expect(rows.filter((r) => r.controls[0] === "text").length).toBeGreaterThanOrEqual(13);
  });
});
