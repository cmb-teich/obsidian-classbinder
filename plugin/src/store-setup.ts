/**
 * A new, empty data store (start the Classbinder in a real vault).
 * Only where neither courses.json nor settings.json exists, so nothing is ever overwritten.
 */
import type { FileAccess } from "./file-access.js";

export type StoreState = "store" | "partial" | "none";

const COURSES = "courses.json";
const SETTINGS = "settings.json";
const SCHEMA = 2;

export async function storeState(files: FileAccess, root: string): Promise<StoreState> {
  const has = await Promise.all([COURSES, SETTINGS].map(async (f) => (await files.read(`${root}/${f}`)) !== null));
  if (has.every(Boolean)) return "store";
  return has.some(Boolean) ? "partial" : "none";
}

const category = (id: string, name: string, weight: number, scale: "grade" | "percent") => ({
  id, name, weight, scale, aggregation: "mean", isActive: true,
});

/** The defaults of the school's assessment concept: 50/20/20/10, previous term 20 %. */
const DEFAULT_SETTINGS = {
  schema: SCHEMA,
  defaults: {
    schema: SCHEMA,
    name: "Grundeinstellung",
    gradeKeyId: "anlage-b-c",
    allowsDecimalGrades: true,
    categories: [
      { ...category("written", "Schriftliche Leistung", 50, "percent"), isRequired: false },
      category("participation", "Mitarbeit", 20, "grade"),
      category("assessment1", "Teilleistung 1", 20, "grade"),
      category("assessment2", "Teilleistung 2", 10, "grade"),
    ],
    previousTerm: { isActive: false, mode: "share", value: 20, basis: "final", isLenient: false },
    rounding: { gradeFromAverage: "truncateDecimal" },
  },
  courses: {},
  students: {},
};

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export function newStoreFiles(root: string): { path: string; content: string }[] {
  return [
    { path: `${root}/${SETTINGS}`, content: json(DEFAULT_SETTINGS) },
    { path: `${root}/${COURSES}`, content: json({ schema: SCHEMA, courses: [] }) },
  ];
}
