import { getIconIds } from "obsidian";
import { messages, type Category } from "../../src/core/index.js";
import type { FileChange } from "./changes.js";
import type { AssessmentSetup } from "./assessment-modal.js";

export const text = messages.plugin;
/** The grades tab icon: Lucide's file-badge where Obsidian has it, else the plugin's own graduation cap. */
export const gradesIcon = () => (getIconIds().includes("lucide-file-badge") ? "file-badge" : "graduation-cap");
export const PANEL_ID = "classbinder-panel";
/** Lines left and right of the participation column. */
export const SET_APART = "is-set-apart";
export const GRADES = [1, 2, 3, 4, 5, 6] as const;
export const MAX_REASON = 200;

export type Mode =
  | { kind: "table" }
  | { kind: "lesson"; date: string; category: Category }
  | { kind: "assessment"; setup: AssessmentSetup }
  | { kind: "stats" }
  | { kind: "notes" }
  | { kind: "admin" };

/** One user action can change several files (entries and manual grades); undo restores all of them. Content null removes a file. */
export type UndoStep = FileChange[];
