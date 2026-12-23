/** The areas of the administration and the pages in them; pure, so the order and the fallbacks are tested. */

export type AdminPage = "class" | "subjects" | "weights" | "keys" | "display" | "data" | "backups" | "print" | "about";
export type AdminArea = "classes" | "grades" | "print" | "data" | "about";

const AREA_PAGES: Record<AdminArea, readonly AdminPage[]> = {
  classes: ["class"],
  grades: ["subjects", "weights", "keys", "display"],
  print: ["print"],
  data: ["data", "backups"],
  about: ["about"],
};

/** Areas that need the data store (classes, subjects, grades) come first and are left out without it. */
const NEEDS_STORE: readonly AdminArea[] = ["classes", "grades"];
const ALL_AREAS: readonly AdminArea[] = ["classes", "grades", "print", "data", "about"];
const STORE_PAGES: readonly AdminPage[] = ["class", "subjects", "weights", "keys", "display", "backups"];

export const areaOfPage = (page: AdminPage): AdminArea => ALL_AREAS.find((a) => AREA_PAGES[a].includes(page))!;
export const firstPageOf = (area: AdminArea): AdminPage => AREA_PAGES[area][0]!;
/** The entries of the side list in an area; one page means no list. */
export const pagesOf = (area: AdminArea): AdminPage[] => (AREA_PAGES[area].length > 1 ? [...AREA_PAGES[area]] : []);
export const areasFor = (hasStore: boolean): AdminArea[] => ALL_AREAS.filter((a) => hasStore || !NEEDS_STORE.includes(a));
/** Without a data store only the pages that need none can be shown; the rest falls back to the storage page. */
export const pageWhenAvailable = (page: AdminPage, hasStore: boolean): AdminPage => (hasStore || !STORE_PAGES.includes(page) ? page : "data");
