import { z } from "zod";

const label = z.string().trim().min(1);

/** The names of the grades 1 to 6, set once for every key (settings.json); points take them with plus and minus. */
export const gradeLabelsSchema = z.strictObject({ 1: label, 2: label, 3: label, 4: label, 5: label, 6: label });

export type GradeLabels = z.infer<typeof gradeLabelsSchema>;

export const DEFAULT_GRADE_LABELS: GradeLabels = { 1: "sehr gut", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" };

export const isDefaultGradeLabels = (labels: GradeLabels): boolean => (Object.keys(DEFAULT_GRADE_LABELS) as unknown as (keyof GradeLabels)[]).every((n) => labels[n] === DEFAULT_GRADE_LABELS[n]);
