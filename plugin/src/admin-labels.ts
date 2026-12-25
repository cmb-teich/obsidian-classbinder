import type { AdminContext } from "./admin-view.js";
import { FormModal, type FormField } from "./form-modal.js";
import { Setting } from "obsidian";
import { group } from "./admin-rows.js";
import { GRADE_NUMBERS, gradeLabelsOf, labelsFromForm, withGradeLabels } from "./grade-labels.js";
import { json } from "./view-helpers.js";
import { text, admin } from "./admin-shared.js";

/** The names of the grades 1 to 6, set once for every grading key. */
export function renderLabelGroup(main: HTMLElement, ctx: AdminContext): void {
  const labels = gradeLabelsOf(ctx.store.settings);
  const box = group(main, admin.labelsPage, { label: admin.editLabels, icon: "pencil", onClick: () => labelsForm(ctx) });
  box.createDiv({ cls: "classbinder-group-note", text: admin.labelsDescription });
  for (const grade of GRADE_NUMBERS) new Setting(box).setName(admin.labelOfGrade(String(grade))).controlEl.createSpan({ text: labels[grade] });
}

export function labelsForm(ctx: AdminContext): void {
  const labels = gradeLabelsOf(ctx.store.settings);
  const fields: FormField[] = GRADE_NUMBERS.map((grade) => ({ key: `label:${grade}`, label: admin.labelOfGrade(String(grade)), kind: "text", value: labels[grade] }));
  new FormModal(ctx.app, admin.labelsTitle, fields, text.saveChanges, async (v) => {
    const parsed = labelsFromForm(v);
    if ("message" in parsed) return parsed;
    await ctx.write([{ path: `${ctx.store.root}/settings.json`, content: json(withGradeLabels(ctx.store.settings, parsed)) }], admin.labelsSaved);
    return null;
  }).open();
}
