import { readFileSync } from "node:fs";
import type { Course, GradeKey, Profile } from "../../src/core/index.js";

export const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
export const readJson = <T = unknown>(path: string): T => JSON.parse(read(path)) as T;

export const gradeKey = (id: "anlage-a" | "anlage-b-c" | "anlage-d-ef" | "anlage-d-q" | "ihk"): GradeKey => readJson<GradeKey>(`fixtures/grade-keys/${id}.json`);

export const TERM = "2026/27-1";

export const avCourse: Course = {
  id: "AX23-D", className: "AX23", subject: "D", program: "AV", term: TERM, gradeKeyId: "anlage-b-c",
};

/** Default profile: weights 50/20/20/10, previous term 20 %. */
export const profile = (): Profile => ({
  schema: 3,
  name: "AV-Standard",
  gradeKeyId: "anlage-b-c",
  allowsDecimalGrades: false,
  categories: [
    { id: "written", name: "Schriftliche Leistung", weight: 50, scale: "percent", aggregation: "mean", isActive: true, isRequired: false },
    { id: "participation", name: "Mitarbeit", weight: 20, scale: "grade", aggregation: "mean", isActive: true },
    { id: "assessment1", name: "Teilleistung 1", weight: 20, scale: "grade", aggregation: "mean", isActive: true },
    { id: "assessment2", name: "Teilleistung 2", weight: 10, scale: "grade", aggregation: "mean", isActive: true },
  ],
  previousTerm: { isActive: true, mode: "share", value: 20, basis: "final", isLenient: false },
  rounding: { gradeFromAverage: "truncateDecimal" },
});

export const withProfile = (change: (p: Profile) => void): Profile => {
  const result = profile();
  change(result);
  return result;
};

/** Q1/Q2 of the vocational grammar school (Anlage D): points 15 to 0, written work = Klausuren. */
export const pointsProfile = (): Profile => ({
  ...profile(),
  name: "Q-Phase",
  gradeKeyId: "anlage-d-q",
  categories: profile().categories.map((c) => (c.id === "written" ? { ...c, name: "Klausuren", isRequired: true } : c)),
  previousTerm: { isActive: false, mode: "share", value: 20, basis: "final", isLenient: false },
  rounding: { gradeFromAverage: "halfToBetter" },
});
