/** The names of the grades 1 to 6: one setting for every key (settings.json); points take them with plus and minus. */
import { DEFAULT_GRADE_LABELS, gradeLabelsSchema, isDefaultGradeLabels, messages, type GradeLabels, type Settings } from "../../src/core/index.js";

const admin = messages.plugin.admin;
const GRADES = [1, 2, 3, 4, 5, 6] as const;

export const gradeLabelsOf = (settings: Settings): GradeLabels => settings.gradeLabels ?? DEFAULT_GRADE_LABELS;

/** Form fields "label:<grade>". Returns the labels or a message with the field it belongs to. */
export function labelsFromForm(values: Record<string, string>): GradeLabels | { field: string; message: string } {
  const entries = GRADES.map((grade) => [grade, (values[`label:${grade}`] ?? "").trim()] as const);
  const empty = entries.find(([, label]) => label === "");
  if (empty) return { field: `label:${empty[0]}`, message: admin.labelMissing(String(empty[0])) };
  return gradeLabelsSchema.parse(Object.fromEntries(entries));
}

/** The settings with the labels; the usual wording is not stored. */
export function withGradeLabels(settings: Settings, labels: GradeLabels): Settings {
  const { gradeLabels: _old, ...rest } = settings;
  return isDefaultGradeLabels(labels) ? rest : { ...rest, gradeLabels: labels };
}

export { GRADES as GRADE_NUMBERS };
