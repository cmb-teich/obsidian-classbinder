/** The areas of the administration and their pages; pure, so the order, the way back and the fallbacks are tested. */

/** An area has one top page; some pages open below it (a class). */
export type AdminPage = "classes" | "class" | "years" | "grades" | "subjects" | "print" | "data" | "backup" | "about";
export type AdminArea = "grades" | "subjects" | "classes" | "years" | "print" | "data" | "backup" | "about";

const AREA_OF: Record<AdminPage, AdminArea> = {
  classes: "classes",
  class: "classes",
  years: "years",
  grades: "grades",
  subjects: "subjects",
  print: "print",
  data: "data",
  backup: "backup",
  about: "about",
};

/** Where the "back" of a sub page leads; a top page has no parent. */
const PARENT: Partial<Record<AdminPage, AdminPage>> = { class: "classes" };

/** Areas that need the data store (grades, subjects, classes) come first and are left out without it. */
const NEEDS_STORE: readonly AdminArea[] = ["grades", "subjects", "classes", "years", "backup"];
const ALL_AREAS: readonly AdminArea[] = ["grades", "subjects", "classes", "years", "print", "data", "backup", "about"];
const STORE_PAGES: readonly AdminPage[] = ["classes", "class", "years", "grades", "subjects", "backup"];

export const areaOfPage = (page: AdminPage): AdminArea => AREA_OF[page];
/** An area opens on the page named like it. */
export const firstPageOf = (area: AdminArea): AdminPage => area;
export const parentPage = (page: AdminPage): AdminPage | null => PARENT[page] ?? null;
export const areasFor = (hasStore: boolean): AdminArea[] => ALL_AREAS.filter((a) => hasStore || !NEEDS_STORE.includes(a));
/** Without a data store only the pages that need none can be shown; the rest falls back to the data page. */
export const pageWhenAvailable = (page: AdminPage, hasStore: boolean): AdminPage => (hasStore || !STORE_PAGES.includes(page) ? page : "data");

/** The page the administration opens on: the one of the last visit, and for a first visit the classes, or the subjects while there are neither classes nor subjects. */
export const openingPage = (current: AdminPage, count: { classes: number; subjects: number }): AdminPage =>
  current === "class" && count.classes === 0 && count.subjects === 0 ? "subjects" : current;
