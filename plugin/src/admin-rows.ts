/** Building blocks of the administration pages: a group (small heading, optional button, a bordered box) of equal rows. */
import { setIcon, Setting } from "obsidian";

export interface GroupAction {
  label: string;
  /** Lucide icon; every text button has one. */
  icon: string;
  onClick: () => void;
  /** Accent colour. Default: the first button of a group, its main action; the others are grey. */
  isPrimary?: boolean;
}

/** The one look of every text button: icon, then label; accent only for creating, adding and assigning. */
export function styleButton(button: HTMLElement, label: string, icon: string, isPrimary = false): void {
  button.empty();
  button.addClass("classbinder-button");
  button.toggleClass("mod-cta", isPrimary);
  setIcon(button.createSpan({ cls: "classbinder-button-icon", attr: { "aria-hidden": "true" } }), icon);
  button.createSpan({ text: label });
}

/** A button in the page, the same everywhere. */
export function actionButton(parent: HTMLElement, action: GroupAction): HTMLButtonElement {
  const button = parent.createEl("button", { attr: { type: "button" } });
  styleButton(button, action.label, action.icon, action.isPrimary);
  button.addEventListener("click", () => action.onClick());
  return button;
}

/** A line of explanation inside a group box, in the look of the descriptions of its rows: one component for every such text. */
export function groupNote(box: HTMLElement, text: string): HTMLElement {
  return box.createDiv({ cls: "classbinder-group-note", text });
}

/** A group: heading with an optional button at its right, then the box that holds the rows. Returns the box. */
export function group(parent: HTMLElement, title: string, actions: GroupAction | GroupAction[] = []): HTMLElement {
  const wrap = parent.createDiv({ cls: "classbinder-group" });
  const head = wrap.createDiv({ cls: "classbinder-group-head" });
  head.createEl("h4", { text: title });
  const list = Array.isArray(actions) ? actions : [actions];
  if (list.length > 0) {
    const buttons = head.createDiv({ cls: "classbinder-group-actions" });
    list.forEach((action, index) => actionButton(buttons, { ...action, isPrimary: action.isPrimary ?? index === 0 }));
  }
  return wrap.createDiv({ cls: "classbinder-group-box" });
}

/** A row that opens a sub page: the whole row is clickable and works with Enter and Space. */
export function navRow(box: HTMLElement, options: { name: string; desc?: string; value?: string; icon?: string; onOpen: () => void }): Setting {
  const setting = new Setting(box).setName(options.name);
  if (options.desc) setting.setDesc(options.desc);
  const el = setting.settingEl;
  el.addClass("classbinder-row-link");
  el.setAttr("role", "button");
  el.setAttr("tabindex", "0");
  if (options.value) setting.controlEl.createSpan({ cls: "classbinder-muted", text: options.value });
  setIcon(setting.controlEl.createSpan({ cls: "classbinder-row-chevron", attr: { "aria-hidden": "true" } }), options.icon ?? "chevron-right");
  el.addEventListener("click", () => options.onOpen());
  el.addEventListener("keydown", (event) => {
    if (event.target !== el || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    options.onOpen();
  });
  return setting;
}

/** The way back from a sub page: "‹ <area>". */
export function backBar(parent: HTMLElement, label: string, onBack: () => void): void {
  const button = parent.createEl("button", { cls: "classbinder-back", attr: { type: "button" } });
  setIcon(button.createSpan({ cls: "classbinder-button-icon" }), "chevron-left");
  button.createSpan({ text: label });
  button.addEventListener("click", () => onBack());
}

/** Title (h3), one short line, as the head of every page. Returns the head, so a page can add buttons. */
export function pageHead(parent: HTMLElement, title: string, description: string): HTMLElement {
  const head = parent.createDiv({ cls: "classbinder-admin-head" });
  const titles = head.createDiv();
  titles.createEl("h3", { text: title });
  titles.createDiv({ cls: "classbinder-muted", text: description });
  return head;
}
