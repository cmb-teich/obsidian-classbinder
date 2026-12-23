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
  /** Benotung (PDF): name under the signature; target folder in the vault or outside it (/…, ~/…). Always set, so a later change of language moves nothing. */
  teacherName: string;
  exportFolder: string;
  /** Where the Markdown notes live (always in the vault); set once, so a later change of language moves nothing. */
  notesFolder: string;
  /** Conversation notes of earlier versions that were taken over into the Markdown notes ("code/course"). */
  importedNotes: string[];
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

/** Version 1.0.0 kept the data directly in Classbinder and the PDFs in Benotungen; such a setup stays as it is. */
const LEGACY_FOLDERS = { store: "Classbinder", export: "Benotungen" };

/** The folders of a new setup: one Classbinder folder with Daten (the plugin's data) and Ausdrucke (PDFs), named in the interface language. */
export function defaultFolders(language: Language): { store: string; export: string; notes: string } {
  return language === "en"
    ? { store: "Classbinder/Data", export: "Classbinder/Printouts", notes: "Classbinder/Notes" }
    : { store: "Classbinder/Daten", export: "Classbinder/Ausdrucke", notes: "Classbinder/Notizen" };
}

export const DEFAULT_SETTINGS: PluginSettings = {
  storeFolder: defaultFolders("de").store,
  keyFile: "",
  showNames: true,
  gradeColors: "notable",
  lastTerm: "",
  lastClass: "",
  lastCourse: "",
  closedTerms: [],
  teacherName: "",
  exportFolder: defaultFolders("de").export,
  notesFolder: defaultFolders("de").notes,
  importedNotes: [],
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
export function migrateSettings(stored: Record<string, unknown> | null, interfaceLanguage: Language = "de", legacyStoreFound = false): PluginSettings {
  const { kanteFolder, ...rest } = stored ?? {};
  const settings = Object.assign({}, DEFAULT_SETTINGS, rest) as PluginSettings;
  // Settings from 1.0.0 lack the folders or hold an empty PDF folder (= Benotungen); a store found in the old place counts as 1.0.0 too.
  const folders = stored !== null || legacyStoreFound ? LEGACY_FOLDERS : defaultFolders(interfaceLanguage);
  if (!("storeFolder" in rest)) settings.storeFolder = folders.store;
  if (!("exportFolder" in rest) || rest.exportFolder === "") settings.exportFolder = folders.export;
  // Notes are new in 1.3.0: every setup gets the standard folder in the interface language.
  if (!("notesFolder" in rest) || rest.notesFolder === "") settings.notesFolder = defaultFolders(interfaceLanguage).notes;
  if (typeof kanteFolder === "string" && !("templateFolder" in rest)) settings.templateFolder = kanteFolder;
  settings.sheetContents = { ...DEFAULT_SETTINGS.sheetContents, ...settings.sheetContents };
  if (!("sheetLanguage" in rest)) settings.sheetLanguage = interfaceLanguage;
  return settings;
}

/** Whether the folders must be written to the settings now, so the first choice stays even if the language changes. */
export const settingsNeedSaving = (stored: Record<string, unknown> | null): boolean =>
  stored === null || !("storeFolder" in stored) || !("exportFolder" in stored) || stored.exportFolder === "" || !("notesFolder" in stored);

/** The look of the standard PDF from the settings. */
export const lookOf = (s: PluginSettings): SheetLook => ({ title: s.sheetTitle, school: s.schoolName, footer: s.sheetFooter, signature: s.sheetSignature });
