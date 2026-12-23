/** The tab bar on top of the view: one place for every part of the plugin (WAI-ARIA tabs pattern). */
import { setIcon } from "obsidian";
import { nextTab } from "./tab-navigation.js";

export interface TabSpec<Id extends string> {
  id: Id;
  label: string;
  icon: string;
  /** Pushed to the end of the bar. */
  atEnd?: boolean;
}

/** Icon and text; in a narrow view the text hides and the name stays as tooltip and accessible name. */
export function renderTabs<Id extends string>(
  parent: HTMLElement,
  options: { label: string; tabs: readonly TabSpec<Id>[]; active: Id; cls: string; onSelect: (id: Id) => void },
): HTMLElement {
  const bar = parent.createDiv({ cls: options.cls, attr: { role: "tablist", "aria-label": options.label } });
  const ids = options.tabs.map((t) => t.id);
  const buttons = new Map<string, HTMLButtonElement>();
  for (const tab of options.tabs) {
    const isActive = tab.id === options.active;
    const button = bar.createEl("button", {
      cls: "classbinder-tab" + (tab.atEnd ? " is-at-end" : ""),
      attr: { type: "button", role: "tab", "aria-selected": String(isActive), "aria-label": tab.label, tabindex: isActive ? "0" : "-1" },
    });
    setIcon(button.createSpan({ cls: "classbinder-tab-icon" }), tab.icon);
    button.createSpan({ cls: "classbinder-tab-label", text: tab.label });
    button.addEventListener("click", () => options.onSelect(tab.id));
    button.addEventListener("keydown", (event) => {
      const target = nextTab(ids, tab.id, event.key);
      if (target === null) return;
      event.preventDefault();
      // The roving focus follows the arrow keys; the tab opens on Enter or Space (the button's click).
      buttons.get(target)?.focus();
    });
    buttons.set(tab.id, button);
  }
  return bar;
}
