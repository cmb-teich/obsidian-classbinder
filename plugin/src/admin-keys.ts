import type { FileChange } from "./changes.js";
import type { AdminContext } from "./admin-view.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { Notice, Setting } from "obsidian";
import { classPaths, SHIPPED_GRADE_KEYS } from "./store.js";
import { copyKey, coursesUsing, deleteProblem, exportKey, importKey, keyFromForm, keyUsage, newKey, keyPath, saveKey, type ChangeScope } from "./grade-keys.js";
import { group } from "./admin-rows.js";
import { halfToBetterOf, keyLabel, usesPercent, type GradeKey } from "../../src/core/index.js";
import { json } from "./view-helpers.js";
import { shownNumber } from "./admin-weights.js";
import { text, admin } from "./admin-shared.js";

/** The grading keys as rows with their actions and who uses them. */
export function renderKeyGroups(main: HTMLElement, ctx: AdminContext): void {
  const { settings, gradeKeys } = ctx.store;
  const box = group(main, admin.keysPage, [
    { label: admin.addKey, icon: "plus", isPrimary: true, onClick: () => newKeyForm(ctx) },
    { label: admin.importKeys, icon: "file-input", onClick: () => void importGradeKey(ctx) },
  ]);
  for (const key of gradeKeys) {
    const usage = keyUsage(settings, ctx.store.courses.courses, ctx.classes, key.id);
    const users = [...usage.classes, ...usage.subjects];
    const label = keyLabel(key.name);
    new Setting(box)
      .setName(label)
      .setDesc(`${admin.keyKinds[key.type]} · ${admin.keyCalcShort[key.type === "pointSteps" ? "points" : usesPercent(key) ? "percent" : "marks"]} · ${users.length === 0 ? admin.keyUnused : admin.keyUsedBy(users.join(", "))}`)
      .addExtraButton((b) => b.setIcon("pencil").setTooltip(admin.editKey(label)).onClick(() => keyForm(ctx, key)))
      .addExtraButton((b) => b.setIcon("copy").setTooltip(admin.copyKey(label)).onClick(() => void copyGradeKey(ctx, key)))
      .addExtraButton((b) => b.setIcon("download").setTooltip(admin.exportKey(label)).onClick(() => void exportGradeKey(ctx, key)))
      .addExtraButton((b) => b.setIcon("trash-2").setTooltip(admin.deleteKey(label)).onClick(() => void deleteGradeKey(ctx, key)));
  }
}

export const keyName = (ctx: AdminContext, id: string) => keyLabel(ctx.store.gradeKeys.find((k) => k.id === id)?.name ?? id);


export const scopeField = (description: string): FormField => ({
  key: "scope",
  label: admin.keyScope,
  description,
  kind: "select",
  value: "newOnly",
  options: [["newOnly", admin.keyScopes.newOnly], ["all", admin.keyScopes.all]],
});

async function copyGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const copy = copyKey(key, ctx.store.gradeKeys, admin.copyName(keyLabel(key.name)));
  await ctx.write([{ path: keyPath(ctx.store.root, copy.id), content: json(copy) }], admin.keyCopied(copy.name));
}

/** The switch "exactly x,5 counts to the better grade": each way of calculating has its own field with its own default. */
const halfField = (field: string, description: string, on: boolean, when?: string, whenValue?: string): FormField => ({
  key: field,
  label: admin.keyHalf,
  description,
  kind: "select",
  value: on ? "on" : "off",
  options: [["on", admin.keyHalfOptions.on], ["off", admin.keyHalfOptions.off]],
  ...(when === undefined ? {} : { showWhen: { key: when, value: whenValue! } }),
});

export function keyForm(ctx: AdminContext, key: GradeKey): void {
  const { settings, gradeKeys } = ctx.store;
  const courses = ctx.store.courses.courses;
  const using = coursesUsing(settings, courses, key.id).length;
  const fields: FormField[] = [
    { key: "name", label: admin.keyName, kind: "text", value: key.name },
    ...key.steps.map((step): FormField => ({ key: `step:${step.grade}`, label: admin.keyStep(String(step.grade)), kind: "text", inputMode: "decimal", value: shownNumber(step.minPercent) })),
    ...Object.entries(key.labels).map(([grade, label]): FormField => ({ key: `label:${grade}`, label: admin.keyLabel(grade), kind: "text", value: label })),
    ...(key.type === "percentSteps"
      ? [
          { key: "calc", label: admin.keyCalc, description: admin.keyCalcDescription, kind: "select" as const, value: usesPercent(key) ? "percent" : "marks", options: [["marks", admin.keyCalcs.marks], ["percent", admin.keyCalcs.percent]] as const },
          halfField("halfMarks", admin.keyHalfMarks, usesPercent(key) || halfToBetterOf(key), "calc", "marks"),
          halfField("halfPercent", admin.keyHalfPercent, usesPercent(key) && halfToBetterOf(key), "calc", "percent"),
        ]
      : [halfField("halfPoints", admin.keyHalfPoints, halfToBetterOf(key))]),
    ...(using > 0 ? [scopeField(admin.keyScopeDescription(using))] : []),
  ];
  new FormModal(ctx.app, admin.editKeyTitle(keyLabel(key.name)), fields, text.saveChanges, async (v) => {
    const edited = keyFromForm(key, v);
    if (typeof edited === "string") return edited;
    const result = saveKey(settings, courses, ctx.classes, gradeKeys, edited, (v.scope ?? "all") as ChangeScope, ctx.closedTerms);
    const changes: FileChange[] = [{ path: keyPath(ctx.store.root, result.key.id), content: json(result.key) }];
    if (result.previous) changes.push({ path: keyPath(ctx.store.root, result.previous.id), content: json(result.previous) });
    for (const [name, info] of Object.entries(result.classInfos)) changes.push({ path: classPaths(ctx.store.root, name).info, content: json(info) });
    if (result.courses.length > 0) changes.push({ path: `${ctx.store.root}/courses.json`, content: json({ ...ctx.store.courses, courses: ctx.store.courses.courses.map((c) => result.courses.find((p) => p.id === c.id) ?? c) }) });
    await ctx.write(changes, admin.keySaved(result.key.name));
    return null;
  }).open();
}

async function deleteGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const problem = deleteProblem(ctx.store.settings, ctx.store.courses.courses, ctx.classes, key, SHIPPED_GRADE_KEYS.map((k) => k.id));
  if (problem) return void new Notice(problem);
  await ctx.write([{ path: keyPath(ctx.store.root, key.id), content: null }], admin.keyDeleted(keyLabel(key.name)));
}

function newKeyForm(ctx: AdminContext): void {
  const fields: FormField[] = [
    { key: "name", label: admin.keyName, kind: "text", value: "" },
    { key: "type", label: admin.keyKind, description: admin.keyKindDescription, kind: "select", value: "percentSteps", options: [["percentSteps", admin.keyKinds.percentSteps], ["pointSteps", admin.keyKinds.pointSteps]] },
  ];
  new FormModal(ctx.app, admin.addKey, fields, admin.next, async (v) => {
    const name = (v.name ?? "").trim();
    if (name === "") return admin.keyNameMissing;
    // The next form saves the key; closing it without saving creates nothing.
    window.setTimeout(() => keyForm(ctx, newKey(ctx.store.gradeKeys, name, v.type === "pointSteps" ? "pointSteps" : "percentSteps")));
    return null;
  }).open();
}

interface SystemDialog {
  showOpenDialogSync(options: object): string[] | undefined;
  showSaveDialogSync(options: object): string | undefined;
}

/** The system's file dialogs; undefined on phones and tablets. */
function systemDialog(): SystemDialog | undefined {
  const req = (window as unknown as { require?: (id: string) => unknown }).require;
  try {
    return (req?.("@electron/remote") as { dialog: SystemDialog } | undefined)?.dialog;
  } catch {
    return undefined;
  }
}

const JSON_FILTER = [{ name: "JSON", extensions: ["json"] }];

async function exportGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(admin.desktopOnlyFiles);
  const path = dialog.showSaveDialogSync({ title: admin.exportKey(key.name), defaultPath: `${key.name.replace(/[\\/:*?"<>|]/g, "-")}.json`, filters: JSON_FILTER });
  if (!path) return;
  await ctx.files.write(path, exportKey(key));
  new Notice(admin.exported(key.name, path));
}

async function importGradeKey(ctx: AdminContext): Promise<void> {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(admin.desktopOnlyFiles);
  const path = dialog.showOpenDialogSync({ title: admin.importKeyTitle, properties: ["openFile"], filters: JSON_FILTER })?.[0];
  if (!path) return;
  const key = importKey((await ctx.files.read(path)) ?? "", ctx.store.gradeKeys);
  if (typeof key === "string") return void new Notice(key);
  const steps = key.steps.map((s) => `${s.grade} ab ${shownNumber(s.minPercent)} %`).join(", ");
  new ConfirmModal(ctx.app, admin.importKeyTitle, admin.importKeyPreview(key.name, admin.keyKinds[key.type], steps), admin.importKeyConfirm, async () => {
    await ctx.write([{ path: keyPath(ctx.store.root, key.id), content: json(key) }], admin.keyImported(key.name));
  }).open();
}
