/** The areas of the administration and their pages; pure, so the order, the way back and the fallbacks are tested. */

/** An area has one top page; some pages open below it (a class, the subject list, the weights, the grading keys, the backups). */
export type AdminPage = "classes" | "class" | "grades" | "subjects" | "weights" | "keys" | "print" | "data" | "backups" | "about";
export type AdminArea = "classes" | "grades" | "print" | "data" | "about";

const AREA_OF: Record<AdminPage, AdminArea> = {
  classes: "classes",
  class: "classes",
  grades: "grades",
  subjects: "grades",
  weights: "grades",
  keys: "grades",
  print: "print",
  data: "data",
  backups: "data",
  about: "about",
};

/** Where the "back" of a sub page leads; a top page has no parent. */
const PARENT: Partial<Record<AdminPage, AdminPage>> = { class: "classes", subjects: "grades", weights: "grades", keys: "grades", backups: "data" };

/** Areas that need the data store (classes, subjects, grades) come first and are left out without it. */
const NEEDS_STORE: readonly AdminArea[] = ["classes", "grades"];
const ALL_AREAS: readonly AdminArea[] = ["classes", "grades", "print", "data", "about"];
const STORE_PAGES: readonly AdminPage[] = ["classes", "class", "grades", "subjects", "weights", "keys", "backups"];

export const areaOfPage = (page: AdminPage): AdminArea => AREA_OF[page];
/** An area opens on the page named like it. */
export const firstPageOf = (area: AdminArea): AdminPage => area;
export const parentPage = (page: AdminPage): AdminPage | null => PARENT[page] ?? null;
export const areasFor = (hasStore: boolean): AdminArea[] => ALL_AREAS.filter((a) => hasStore || !NEEDS_STORE.includes(a));
/** Without a data store only the pages that need none can be shown; the rest falls back to the data page. */
export const pageWhenAvailable = (page: AdminPage, hasStore: boolean): AdminPage => (hasStore || !STORE_PAGES.includes(page) ? page : "data");
