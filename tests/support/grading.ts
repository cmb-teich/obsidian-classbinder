import { calculateStudent, type Entry, type Hint, type Profile } from "../../src/core/index.js";
import { gradeKey, profile } from "./fixtures.js";

let counter = 0;
export const entry = (fields: Record<string, unknown>): Entry =>
  ({ id: `t${++counter}`, studentId: "S01", courseId: "AX23-D", categoryId: "assessment1", scale: "grade", value: 2, ...fields }) as Entry;

export const graded = (categoryId: string, value: number, fields: Record<string, unknown> = {}) =>
  entry({ categoryId, value, ...fields });

export const calculate = (entries: Entry[], rules: Profile = profile(), previousGrade?: number) =>
  calculateStudent({ profile: rules, gradeKey: gradeKey("anlage-b-c"), entries, previousGrade });

export const codes = (result: { hints: Hint[] }) => result.hints.map((h) => h.code);
