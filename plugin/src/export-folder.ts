/**
 * Where the Benotung PDFs go (configurable, oriented to the vault).
 * A folder is either a vault path ("Classbinder/Ausdrucke") or a path outside the vault ("/…" or "~/…");
 * below it the PDFs land in <school year>/<class>, created when missing.
 * The store folder stays free of names, so the default lies beside it (Classbinder/Daten and Classbinder/Ausdrucke), not inside.
 */
import { languageInUse, messages } from "../../src/core/index.js";
import { defaultFolders } from "./settings-data.js";

export const isOutsideVault = (folder: string) => folder.startsWith("/") || folder === "~" || folder.startsWith("~/");

const trimSlashes = (folder: string) => folder.replace(/\/+$/, "");

/** "2026/27-1" → "2026-27": one folder per school year, both halves together. */
const schoolYearOf = (term: string) => term.replace(/-[12]$/, "").replace("/", "-");

export function exportFolderFor(setting: string, term: string, className: string): string {
  const base = trimSlashes(setting.trim()) || defaultFolders(languageInUse()).export;
  return `${base}/${schoolYearOf(term)}/${className}`;
}

export function absoluteFolder(folder: string, vaultPath: string, home: string): string {
  if (folder === "~" || folder.startsWith("~/")) return home + folder.slice(1);
  if (folder.startsWith("/")) return folder;
  return `${trimSlashes(vaultPath)}/${folder}`;
}

export function folderProblem(folder: string): string | null {
  return folder.split("/").includes("..") ? messages.plugin.pdf.folderClimbs : null;
}
