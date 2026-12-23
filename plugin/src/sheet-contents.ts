/** The choice of sheet contents in the PDF export form: default from the settings, changeable per export. */
import { messages } from "../../src/core/index.js";
import { SHEET_CONTENT_KEYS, type SheetContents } from "./data-sheet.js";
import type { FormField } from "./form-modal.js";

const text = messages.plugin.pdf;

export function contentsField(contents: SheetContents): FormField {
  return {
    key: "contents",
    label: text.contents,
    description: text.contentsDescription,
    kind: "checklist",
    value: SHEET_CONTENT_KEYS.filter((k) => contents[k]).join("\n"),
    options: SHEET_CONTENT_KEYS.map((k) => [k, text.contentLabels[k]] as const),
  };
}

/** The checklist value, one chosen key per line, back to the contents. */
export function parseContents(value: string): SheetContents {
  const chosen = new Set(value.split("\n"));
  return Object.fromEntries(SHEET_CONTENT_KEYS.map((k) => [k, chosen.has(k)])) as unknown as SheetContents;
}
