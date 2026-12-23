/** The tab bar on top of the view: one place for every part of the plugin (WAI-ARIA tabs pattern). */
import { setIcon } from "obsidian";
import { nextTab } from "./tab-navigation.js";

/** The page is drawn again on a tab change; the focus moves to the new bar so a keyboard user keeps their place. */
let focusAfterDraw: string | null = null;

export interface TabSpec<Id extends string> {
  id: Id;
  label: string;
  icon: string;
  /** Pushed to the end of the bar. */
  atEnd?: boolean;
}

/**
 * Icon and text; in a narrow view the text hides and the name stays as tooltip and accessible name.
 * Returns the panel that belongs to the active tab: whatever the tab shows goes in there.
 */
export function renderTabs<Id extends string>(
  parent: HTMLElement,
  options: { label: string; idPrefix: string; tabs: readonly TabSpec<Id>[]; active: Id; cls: string; onSelect: (id: Id) => void },
): HTMLElement {
  const bar = parent.createDiv({ cls: options.cls, attr: { role: "tablist", "aria-label": options.label } });
  const ids = options.tabs.map((t) => t.id);
  const buttons = new Map<string, HTMLButtonElement>();
  for (const tab of options.tabs) {
    const isActive = tab.id === options.active;
    const button = bar.createEl("button", {
      cls: "classbinder-tab" + (tab.atEnd ? " is-at-end" : ""),
      attr: {
        type: "button",
        role: "tab",
        id: `${options.idPrefix}-tab-${tab.id}`,
        "aria-controls": `${options.idPrefix}-panel`,
        "aria-selected": String(isActive),
        "aria-label": tab.label,
        tabindex: isActive ? "0" : "-1",
      },
    });
    setIcon(button.createSpan({ cls: "classbinder-tab-icon" }), tab.icon);
    button.createSpan({ cls: "classbinder-tab-label", text: tab.label });
    button.addEventListener("click", () => {
      if (!isActive) focusAfterDraw = button.id;
      options.onSelect(tab.id);
    });
    if (focusAfterDraw === button.id) {
      focusAfterDraw = null;
      button.focus();
    }
    button.addEventListener("keydown", (event) => {
      const target = nextTab(ids, tab.id, event.key);
      if (target === null) return;
      event.preventDefault();
      // The roving focus follows the arrow keys; the tab opens on Enter or Space (the button's click).
      buttons.get(target)?.focus();
    });
    buttons.set(tab.id, button);
  }
  // display: contents (see styles): the panel only names the content for assistive technology, the layout stays.
  return parent.createDiv({ cls: "classbinder-tabpanel", attr: { role: "tabpanel", id: `${options.idPrefix}-panel`, "aria-labelledby": `${options.idPrefix}-tab-${options.active}` } });
}
