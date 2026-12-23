/** The plugin settings as data, without Obsidian, so tests can check the defaults and the migration. */
import { DEFAULT_SHEET_CONTENTS, type SheetContents } from "./data-sheet.js";
import type { GradeColors } from "./grade-tone.js";
import type { SheetLook } from "./sheet-html.js";
import type { Language } from "../../src/core/index.js";

export interface PluginSettings {
  storeFolder: string;
  keyFile: string;
  showNames: boolean;
  /** Background colour of the final grade. */
  gradeColors: GradeColors;
  lastTerm: string;
  lastClass: string;
  lastCourse: string;
  /** Terms that can only be read; kept in the plugin settings, not in the store. */
  closedTerms: string[];
  /** Benotung (PDF): name under the signature; target folder in the vault (empty = Benotungen) or outside it (/…, ~/…). */
  teacherName: string;
  exportFolder: string;
  /** Empty: the built-in standard PDF; a folder: Typst with the template there. */
  templateFolder: string;
  typstPath: string;
  schoolName: string;
  /** What the grade sheet holds by default; each export may change it once. */
  sheetContents: SheetContents;
  /** The few choices of the standard PDF; empty title = "Benotung", empty footer = none. */
  sheetTitle: string;
  sheetFooter: string;
  sheetSignature: boolean;
  /** Language of the grade sheet; at first start the interface language. Grade words stay German. */
  sheetLanguage: Language;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  storeFolder: "Classbinder",
  keyFile: "",
  showNames: true,
  gradeColors: "notable",
  lastTerm: "",
  lastClass: "",
  lastCourse: "",
  closedTerms: [],
  teacherName: "",
  exportFolder: "",
  templateFolder: "",
  typstPath: "",
  schoolName: "",
  sheetContents: DEFAULT_SHEET_CONTENTS,
  sheetTitle: "",
  sheetFooter: "",
  sheetSignature: true,
  sheetLanguage: "de",
};

/** Stored settings with defaults for keys added later; the template setting of earlier versions is taken over. */
export function migrateSettings(stored: Record<string, unknown> | null, interfaceLanguage: Language = "de"): PluginSettings {
  const { kanteFolder, ...rest } = stored ?? {};
  const settings = Object.assign({}, DEFAULT_SETTINGS, rest) as PluginSettings;
  if (typeof kanteFolder === "string" && !("templateFolder" in rest)) settings.templateFolder = kanteFolder;
  settings.sheetContents = { ...DEFAULT_SETTINGS.sheetContents, ...settings.sheetContents };
  if (!("sheetLanguage" in rest)) settings.sheetLanguage = interfaceLanguage;
  return settings;
}

/** The look of the standard PDF from the settings. */
export const lookOf = (s: PluginSettings): SheetLook => ({ title: s.sheetTitle, school: s.schoolName, footer: s.sheetFooter, signature: s.sheetSignature });
