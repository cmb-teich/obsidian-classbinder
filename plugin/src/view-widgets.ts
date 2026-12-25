import type { GradesView } from "./view.js";
import type { PrintWhat } from "./view-export.js";
import type { Row } from "./table-model.js";
import { Platform, setIcon, setTooltip } from "obsidian";
import { environment } from "./pdf-export.js";
import { openPrint } from "./view-print.js";
import { selectField } from "./select-field.js";
import { text } from "./view-shared.js";

export function renderError(view: GradesView, root: HTMLElement, message: string): void {
  const box = root.createDiv({ cls: "classbinder-message", attr: { role: "alert" } });
  box.createEl("h3", { text: text.loadError });
  box.createEl("p", { text: message });
  box.createEl("p", { cls: "classbinder-muted", text: text.loadErrorHelp });
  button(view, box, { label: text.reload, icon: "refresh-cw", onClick: () => void view.reload(true) });
}

export function renderMessage(view: GradesView, root: HTMLElement, message: string): void {
  root.createDiv({ cls: "classbinder-message", text: message });
}

export function button(view: GradesView, 
  parent: HTMLElement,
  options: {
    label: string;
    icon?: string;
    cta?: boolean;
    iconOnly?: boolean;
    /** A normal grey button with only an icon (square), unlike the flat icon of iconOnly. */
    square?: boolean;
    pressed?: boolean;
    tooltip?: string;
    /** In a narrow view only the icon stays (container query); the label then is the tooltip. */
    collapse?: "early" | "late";
    onClick: (event: MouseEvent) => void;
  },
): HTMLButtonElement {
  const el = parent.createEl("button", { cls: "classbinder-button", attr: { type: "button" } });
  // The tooltip (Obsidian sets it as aria-label) keeps the name when the label is hidden.
  if (options.collapse) el.addClass(`classbinder-collapse-${options.collapse}`);
  if (options.cta) el.addClass("mod-cta");
  if (options.icon) setIcon(el.createSpan({ cls: "classbinder-button-icon" }), options.icon);
  if (options.iconOnly || options.square) {
    if (options.square) el.addClass("classbinder-button-square");
    else el.addClass("clickable-icon");
    el.setAttr("aria-label", options.label);
  } else {
    el.createSpan({ cls: options.collapse ? "classbinder-button-label" : "", text: options.label });
  }
  if (options.pressed !== undefined) el.setAttr("aria-pressed", String(options.pressed));
  if (options.tooltip || options.iconOnly || options.square || options.collapse) setTooltip(el, options.tooltip ?? options.label);
  el.addEventListener("click", options.onClick);
  return el;
}

/** A choice whose label is read out but not shown: the value says what it is ("1. Hj. 26/27 · CZ24 · IF"). */
export function select(view: GradesView, parent: HTMLElement, label: string, options: [string, string][], value: string, onChange: (value: string) => void, long?: (key: string) => string): void {
  selectField(parent, label, options, value, onChange, long);
}

/** Table and evaluation as two views of the same course. */
export function viewSwitch(view: GradesView, parent: HTMLElement, current: "table" | "stats"): HTMLElement {
  const group = parent.createDiv({ cls: "classbinder-segmented", attr: { role: "group", "aria-label": text.viewSwitch } });
  button(view, group, { label: text.tableView, icon: "table", pressed: current === "table", collapse: "early", onClick: () => current === "stats" && view.leaveMode() });
  button(view, group, { label: text.statsButton, icon: "bar-chart-3", pressed: current === "stats", collapse: "early", onClick: () => current === "table" && view.startStats() });
  return group;
}

/**
 * One printer icon for paper and PDF, never with text, in the head bars of the table (left of the eye, which is left of the
 * ··· menu) and the evaluation (last, where there is no eye). The PDF needs the printer and files of the computer, so a phone or tablet has none.
 */
export function printButton(view: GradesView, parent: HTMLElement, what: PrintWhat): void {
  if (!Platform.isDesktopApp) return;
  button(view, parent, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => openPrint(view, what) });
}

export function hintIcon(view: GradesView, parent: HTMLElement, row: Row): void {
  const icon = parent.createSpan({ cls: "classbinder-hint-icon", attr: { role: "img" } });
  setIcon(icon, "alert-triangle");
  const description = row.hasNoEntries ? text.noEntriesYet : row.hints.map((h) => h.message).join(" ");
  icon.setAttr("aria-label", `${text.hintTitle}: ${description}`);
  setTooltip(icon, description);
}

export function manualMark(view: GradesView, parent: HTMLElement, label: string): void {
  const icon = parent.createSpan({ cls: "classbinder-manual-icon", attr: { role: "img", "aria-label": label } });
  setIcon(icon, "pencil");
  setTooltip(icon, label);
}

export function renderStatus(view: GradesView, root: HTMLElement): void {
  const bar = root.createDiv({ cls: "classbinder-status" });
  const live = bar.createSpan({ attr: { role: "status", "aria-live": "polite" } });
  if (!view.status) return;
  // Text set after insertion, so screen readers announce it although the view was drawn anew.
  const message = view.status.message;
  window.setTimeout(() => live.setText(message), 50);
  if (view.status.canUndo) button(view, bar, { label: text.undo, icon: "undo-2", onClick: () => void view.undo() });
  const reveal = view.status.reveal;
  if (reveal) button(view, bar, { label: text.pdf.reveal, icon: "folder-open", onClick: () => environment()?.showInFolder(reveal) });
}
