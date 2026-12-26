import type { FileChange } from "./changes.js";
import type { AdminContext } from "./admin-view.js";
import { AdminError } from "./admin.js";
import { FormModal, type FormField } from "./form-modal.js";
import { PARTICIPATION } from "./grade-book.js";
import { Setting } from "obsidian";
import { categoryLabel, keyLabel, messages, type Category, type Course, type ProfilePatch, shownDecimal } from "../../src/core/index.js";
import { formatRange, parseRange, type Range } from "./assessment-plan.js";
import { group, navRow } from "./admin-rows.js";
import { holdClosedTerms, setWeights } from "./catalog.js";
import { json } from "./view-helpers.js";
import { CLASS_KEY, chosenKeyId, setCourseKey, shownKeyChoice } from "./class-setup.js";
import { text, admin } from "./admin-shared.js";

function hasWeightPatch(patch: ProfilePatch): boolean {
  const categories = patch.categories === undefined ? [] : Array.isArray(patch.categories) ? patch.categories : Object.values(patch.categories);
  return categories.some((c) => c.weight !== undefined) || patch.previousTerm?.value !== undefined;
}

export const weightsAreCustom = (ctx: AdminContext, courseId: string) => ctx.store.settings.courses[courseId] !== undefined && hasWeightPatch(ctx.store.settings.courses[courseId]);

export const shownNumber = (value: number) => value.toLocaleString(messages.format.locale);

/** Weights need not add up to 100; the core scales them (hint W01). */
const FULL_WEIGHT = 100;

/** "" → null (as the defaults); otherwise a number ≥ 0, with a comma or a point. */
function parsedWeight(value: string): number | null | "invalid" {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return null;
  return /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : "invalid";
}

/** The default weights as rows, the sum with its check, and the subjects that have their own weights. */
export function renderWeightGroups(main: HTMLElement, ctx: AdminContext): void {
  const defaults = ctx.store.settings.defaults;
  const box = group(main, admin.weightsPage, { label: admin.editWeights, icon: "pencil", onClick: () => weightsForm(ctx, null) });
  for (const category of defaults.categories) {
    const setting = new Setting(box).setName(categoryLabel(category.name));
    if (!category.isActive) setting.setDesc(admin.areaInactive);
    setting.controlEl.createSpan({ cls: "classbinder-number", text: `${shownNumber(category.weight)} %` });
  }
  const sum = defaults.categories.filter((c) => c.isActive).reduce((total, c) => total + c.weight, 0);
  const sumRow = new Setting(box).setName(admin.weightSum);
  if (sum !== FULL_WEIGHT) sumRow.setDesc(admin.weightSumNote(shownNumber(sum))).descEl.addClass("mod-warning");
  sumRow.controlEl.createSpan({ cls: "classbinder-number", text: `${shownNumber(sum)} %` });
  const previous = defaults.previousTerm;
  const share = shownNumber(previous.value);
  const rest = shownNumber(FULL_WEIGHT - previous.value);
  const previousRow = new Setting(box).setName(admin.previousRow).setDesc(previous.isActive ? admin.previousShareLine(share, rest) : admin.previousShareTicked(share, rest));
  previousRow.controlEl.createSpan({ cls: "classbinder-number", text: `${share} %` });

  const custom = ctx.store.courses.courses.filter((c) => weightsAreCustom(ctx, c.id));
  if (custom.length === 0) return;
  const own = group(main, admin.overridesHeading);
  for (const course of custom) {
    navRow(own, { name: `${course.subject} ${course.className}`, desc: text.term(course.term), onOpen: () => weightsForm(ctx, course) });
  }
}

/** What a course patch says about one area (undefined: nothing, the area follows the defaults). */
const ownArea = (patch: ProfilePatch | undefined, id: string) => {
  const categories = patch?.categories;
  if (categories === undefined) return undefined;
  return Array.isArray(categories) ? categories.find((c) => c.id === id) : categories[id];
};

const writtenIsActive = (patch: ProfilePatch) => ownArea(patch, "written")?.isActive !== false;

const weightField = (course: Course | null, key: string, label: string, standard: number, own: number | undefined): FormField => ({
  key,
  label,
  kind: "text",
  unit: "%",
  value: course ? (own === undefined ? "" : shownDecimal(String(own))) : shownDecimal(String(standard)),
  ...(course ? { description: admin.asDefault(shownNumber(standard)), placeholder: shownNumber(standard) } : {}),
});

/** The fields only a course has: its key, whether written work is required, whether it is a written subject. */
function courseOnlyFields(ctx: AdminContext, course: Course, patch: ProfilePatch | undefined): FormField[] {
  const writtenDefault = ctx.store.settings.defaults.categories.find((c) => c.id === "written")?.isRequired ?? false;
  const classKeyId = ctx.classes.find((c) => c.name === course.className)?.info?.gradeKeyId;
  const classKey = ctx.store.gradeKeys.find((k) => k.id === classKeyId);
  const keys = ctx.store.gradeKeys.map((k) => [k.id, keyLabel(k.name)] as const);
  return [
    {
      key: "gradeKeyId",
      label: admin.subjectKey,
      description: admin.subjectKeyDescription,
      kind: "select",
      value: shownKeyChoice(course.gradeKeyId, classKey?.id),
      options: classKey ? [[CLASS_KEY, admin.sameAsClassNamed(keyLabel(classKey.name))] as const, ...keys] : keys,
    },
    {
      key: "writtenRequired",
      label: admin.writtenRequired,
      description: admin.writtenRequiredDescription,
      kind: "select",
      value: (ownArea(patch, "written")?.isRequired ?? writtenDefault) ? "on" : "off",
      options: [["on", admin.writtenRequiredOptions.on], ["off", admin.writtenRequiredOptions.off]],
    },
    {
      key: "written",
      label: admin.writtenSubject,
      description: admin.writtenSubjectDescription,
      kind: "select",
      value: patch === undefined || writtenIsActive(patch) ? "yes" : "no",
      options: [["yes", admin.writtenSubjectYes], ["no", admin.writtenSubjectNo]],
    },
  ];
}

/** Planned numbers only per course; not for lesson grades, which are many. */
const countableAreas = (ctx: AdminContext, course: Course | null) => (course ? ctx.store.settings.defaults.categories.filter((c) => c.id !== PARTICIPATION) : []);

function plannedField(c: Category, patch: ProfilePatch | undefined): FormField {
  const own = ownArea(patch, c.id);
  return {
    key: `planned:${c.id}`,
    label: admin.plannedLabel(categoryLabel(c.name)),
    description: admin.plannedDescription,
    kind: "text",
    check: (value) => (parseRange(value) === "invalid" ? admin.plannedCheck : null),
    value: own?.plannedCount === undefined ? "" : formatRange({ min: own.plannedCount, max: Math.max(own.plannedCount, own.plannedMax ?? own.plannedCount) }),
  };
}

/** Areas are renamed here, next to their weights: "Teilleistung 1" may become "Projektarbeit". The note once, above the first name. */
const nameFields = (ctx: AdminContext, course: Course | null, patch: ProfilePatch | undefined): FormField[] =>
  ctx.store.settings.defaults.categories.map((c, i): FormField => ({
    key: `name:${c.id}`,
    label: admin.areaName(categoryLabel(c.name)),
    ...(i === 0 ? { description: course ? admin.areaNameCourse : admin.areaNameDefault } : {}),
    kind: "text",
    value: course ? (ownArea(patch, c.id)?.name ?? "") : categoryLabel(c.name),
    ...(course ? { placeholder: categoryLabel(c.name) } : {}),
  }));

function weightFields(ctx: AdminContext, course: Course | null): FormField[] {
  const defaults = ctx.store.settings.defaults;
  const patch = course ? ctx.store.settings.courses[course.id] : undefined;
  return [
    ...nameFields(ctx, course, patch),
    ...defaults.categories.map((c) => weightField(course, `category:${c.id}`, categoryLabel(c.name), c.weight, ownArea(patch, c.id)?.weight)),
    weightField(course, "previousShare", admin.previousShare, defaults.previousTerm.value, patch?.previousTerm?.value),
    ...(course
      ? []
      : [{ key: "previousIncluded", label: admin.previousIncluded, description: admin.previousIncludedDescription, kind: "select" as const, value: defaults.previousTerm.isActive ? "yes" : "no", options: [["no", admin.previousIncludedNo], ["yes", admin.previousIncludedYes]] as const }]),
    ...(course ? courseOnlyFields(ctx, course, patch) : []),
    ...countableAreas(ctx, course).map((c) => plannedField(c, patch)),
  ];
}

/** What the form says, or the first mistake in it. */
function parsedWeights(ctx: AdminContext, course: Course | null, v: Record<string, string>): { categories: Record<string, number | null>; share: number | null; planned: Record<string, Range | null>; names: Record<string, string | null> } | string {
  const defaults = ctx.store.settings.defaults;
  const categories: Record<string, number | null> = {};
  for (const c of defaults.categories) {
    const parsed = parsedWeight(v[`category:${c.id}`] ?? "");
    if (parsed === "invalid" || (parsed === null && !course)) return admin.weightInvalid(categoryLabel(c.name));
    categories[c.id] = parsed;
  }
  const share = parsedWeight(v.previousShare ?? "");
  if (share === "invalid" || (share === null && !course)) return admin.weightInvalid(admin.previousShare);
  const planned: Record<string, Range | null> = {};
  for (const c of countableAreas(ctx, course)) {
    const parsed = parseRange(v[`planned:${c.id}`] ?? "");
    if (parsed === "invalid") return admin.plannedInvalid(categoryLabel(c.name));
    planned[c.id] = parsed;
  }
  const names: Record<string, string | null> = {};
  for (const c of defaults.categories) {
    const typed = (v[`name:${c.id}`] ?? "").trim();
    // Unchanged defaults keep their stored name, so a shipped name still follows the language.
    if (!course && (typed === "" || typed === categoryLabel(c.name))) continue;
    names[c.id] = typed === "" ? null : typed;
  }
  return { categories, share, planned, names };
}

async function saveWeights(ctx: AdminContext, course: Course | null, v: Record<string, string>): Promise<string | null> {
  const settings = ctx.store.settings;
  const parsed = parsedWeights(ctx, course, v);
  if (typeof parsed === "string") return parsed;
  try {
    const writtenDefault = settings.defaults.categories.find((c) => c.id === "written")?.isRequired ?? false;
    const previousIncluded = course ? undefined : v.previousIncluded === "yes";
    const required = v.writtenRequired === "on";
    const courseOnly = course ? { isWritten: v.written === "no" ? false : null, writtenRequired: required === writtenDefault ? null : required } : {};
    const next = setWeights(settings, course?.id ?? null, {
      categories: parsed.categories,
      previousShare: parsed.share,
      planned: parsed.planned,
      names: parsed.names,
      ...courseOnly,
      ...(previousIncluded === undefined ? {} : { previousIncluded }),
    });
    // New defaults leave the grades of closed terms as they were.
    const held = course ? next : holdClosedTerms(settings, next, ctx.store.courses.courses, ctx.closedTerms, ctx.store.gradeKeys);
    const status = course ? admin.courseWeightsSaved(course.subject, course.className) : admin.weightsSaved;
    const changes: FileChange[] = [{ path: `${ctx.store.root}/settings.json`, content: json(held) }];
    const keyId = course && v.gradeKeyId !== undefined ? chosenKeyId(v.gradeKeyId, ctx.classes.find((c) => c.name === course.className)?.info?.gradeKeyId) : undefined;
    if (course && keyId !== undefined && keyId !== course.gradeKeyId) {
      changes.push({ path: `${ctx.store.root}/courses.json`, content: json(setCourseKey(ctx.store.courses, course.id, keyId)) });
    }
    await ctx.write(changes, status);
    return null;
  } catch (error) {
    if (error instanceof AdminError) return error.message;
    throw error;
  }
}

/** Defaults (course null) or one course; a course field left empty follows the defaults. */
export function weightsForm(ctx: AdminContext, course: Course | null): void {
  const title = course ? admin.courseWeightsTitle(course.subject, course.className) : admin.editWeights;
  new FormModal(ctx.app, title, weightFields(ctx, course), text.saveChanges, (v) => saveWeights(ctx, course, v)).open();
}
