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
import { FakeEl, FakeModal, focused, installGlobals, optionsOf, rowsIn, rowsOf, scrolled } from "../support/fake-ui.js";
import { renderClass } from "../../plugin/src/admin-classes.js";
import { renderSubjectGroup } from "../../plugin/src/admin-subjects.js";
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
  it("class: name, key, subjects, then the hint where a missing subject is made, in this order", async () => {
    addClass(await context());
    const rows = rowsOf(lastForm());
    expect(rows.map((r) => r.label)).toEqual([admin.className, admin.classKey, admin.classSubjects, "", ""]);
    expect(rows[3]!.description).toBe(admin.classMissingSubjectHint);
    expect(rows.slice(0, 2).map((r) => r.controls)).toEqual([["text"], ["select"]]);
    expect(rows[2]!.controls.every((c) => c === "checkbox")).toBe(true);
    expect(rows[3]!.controls).toEqual([]);
  });

  it("class without any subject in the list: only the hint, no empty list of ticks", async () => {
    const ctx = await context();
    ctx.store.subjects.subjects.length = 0;
    addClass(ctx);
    const rows = rowsOf(lastForm());
    expect(rows.map((r) => r.label)).toEqual([admin.className, admin.classKey, admin.classSubjects, ""]);
    expect(rows[2]!.controls).toEqual([]);
    expect(rows[2]!.description).toBe(admin.classNoSubjectsHint);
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

  it("subject list: the name and the abbreviation only; the classes are a setting of the class", async () => {
    const ctx = await context();
    ctx.store.subjects.subjects.push({ code: "BSP" } as never);
    const page = new FakeEl("div");
    renderSubjectGroup(page as unknown as HTMLElement, ctx);
    const rows = rowsIn(page).map((r) => [r.label, r.description]);
    expect(rows).toEqual([["Mathematik", "M"], ["BSP", ""]]);
  });

  it("empty lists in a group box use the one note component, not a loose paragraph", async () => {
    const ctx = await context();
    (ctx as unknown as { button: unknown }).button = (parent: FakeEl, o: { label: string }) => parent.createEl("button", { text: o.label });
    const info = { gradeKeyId: "anlage-a" };
    const page = new FakeEl("div");
    renderClass(page as unknown as HTMLElement, ctx, { name: "NEU1", info, members: [] } as never);
    const notes = page.all().filter((e) => e.classes.has("classbinder-group-note")).map((e) => e.textContent);
    expect(notes).toContain(admin.noStudentsYet);
    expect(page.all().some((e) => e.tag === "p" && e.textContent === admin.noStudentsYet)).toBe(false);
  });

  it("weights: every number field shows the unit % behind it and names it for screen readers", async () => {
    const ctx = await context();
    weightsForm(ctx, null);
    const rows = rowsOf(lastForm()).filter((r) => r.controls[0] === "text" && !r.label.startsWith("Name von"));
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) {
      const all = row.setting.controlEl.all();
      expect(all.some((e) => e.classes.has("classbinder-unit") && e.textContent === "%"), row.label).toBe(true);
      expect(all.find((e) => e.tag === "input")!.attrs["aria-label"], row.label).toBe(`${row.label} (%)`);
    }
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

  it("grading key: name, limits, calculation, half points", async () => {
    const ctx = await context();
    keyForm(ctx, ctx.store.gradeKeys.find((k) => k.id === "anlage-a")!);
    const rows = rowsOf(lastForm()).filter((r) => r.label !== "");
    expect(rows[0]!.label).toBe(admin.keyName);
    for (const row of rows) expect(row.controls.length, row.label).toBeGreaterThan(0);
    expect(rows.filter((r) => r.controls[0] === "text").length).toBe(7);
  });

  it("a message about one field stands under that field and the field is focused and in view", async () => {
    const ctx = await context();
    keyForm(ctx, ctx.store.gradeKeys.find((k) => k.id === "anlage-a")!);
    const modal = lastForm();
    const rows = rowsOf(modal);
    const grade2 = rows.find((r) => r.label === admin.keyStep("2"))!;
    const input = grade2.setting.controlEl.all().find((e) => e.tag === "input")!;
    input.value = "99";
    input.fire("input");
    const submit = rows[rows.length - 1]!.setting.controlEl.all().filter((e) => e.tag === "button").pop()!;
    submit.fire("click");
    await new Promise((r) => setTimeout(r, 0));
    const children = modal.contentEl.children;
    const error = children.find((c) => c.classes.has("classbinder-error-text"))!;
    expect(error.textContent).not.toBe("");
    expect(children[children.indexOf(error) - 1]).toBe(grade2.setting.settingEl);
    expect(focused.el).toBe(input);
    expect(scrolled.els).toContain(input);
  });
});

describe("plugin: the class page and the class list", () => {
  it("a class page has its actions as visible buttons, and archiving becomes 'reactivate' for an archived class", async () => {
    const { renderClass } = await import("../../plugin/src/admin-classes.js");
    const { FakeEl } = await import("../support/fake-ui.js");
    const ctx = await context();
    const labels: string[] = [];
    (ctx as unknown as { button: unknown }).button = (_parent: unknown, o: { label: string }) => {
      labels.push(o.label);
      return new FakeEl("button");
    };
    const active = { name: "IH26", info: { gradeKeyId: "anlage-a" }, members: [] };
    renderClass(new FakeEl("div") as never, ctx, active as never);
    expect(labels.slice(0, 2)).toEqual([admin.editClassShort, admin.archiveClass]);
    labels.length = 0;
    renderClass(new FakeEl("div") as never, ctx, { ...active, info: { ...active.info, isArchived: true } } as never);
    expect(labels.slice(0, 2)).toEqual([admin.editClassShort, admin.unarchiveClass]);
  });
});

describe("plugin: archived classes in the class list", () => {
  it("wait in a closed section 'Archived (n)' below, which exists only when there are some", async () => {
    const { renderClasses } = await import("../../plugin/src/admin-view.js");
    const { FakeEl } = await import("../support/fake-ui.js");
    const ctx = await context();
    const shell = { closedTerms: [], panels: {}, state: ctx.state } as never;
    const klass = (name: string, isArchived = false) => ({ name, info: { gradeKeyId: "anlage-a", ...(isArchived ? { isArchived } : {}) }, members: [] });
    (ctx as unknown as { classes: unknown[] }).classes = [klass("AX22", true), klass("IH26"), klass("BY25", true)];
    (ctx as unknown as { state: unknown }).state = { page: "classes", className: null, tab: "students" };
    (ctx as unknown as { rerender: () => void }).rerender = () => undefined;
    const main = new FakeEl("div");
    renderClasses(main as never, shell, ctx);
    const sections = main.all().filter((e) => e.tag === "details");
    expect(sections).toHaveLength(1);
    expect(sections[0]!.children[0]!.textContent).toBe(admin.archivedGroup(2));
    expect(sections[0]!.attrs.open).toBeUndefined();
    // the two archived classes are rows of the section, the active class is outside of it
    expect(sections[0]!.all().filter((e) => e.classes.has("setting-item"))).toHaveLength(2);
    const outside = main.all().filter((e) => e.classes.has("setting-item") && !sections[0]!.all().includes(e));
    expect(outside.length).toBeGreaterThanOrEqual(1);

    const none = new FakeEl("div");
    (ctx as unknown as { classes: unknown[] }).classes = [klass("IH26")];
    renderClasses(none as never, shell, ctx);
    expect(none.all().filter((e) => e.tag === "details")).toHaveLength(0);
  });
});
