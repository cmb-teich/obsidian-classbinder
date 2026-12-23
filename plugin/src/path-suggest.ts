import { Scope, type App } from "obsidian";
import { moveSelection, opensList, suggestedEntries } from "./path-suggest-logic.js";

export interface PathSuggestOptions {
  app: App;
  /** The places to offer, read each time the list opens. */
  entries: () => string[];
  /** Shown instead of the list when there is nothing to offer. */
  emptyText: string;
}

const GONE_CHECK_MS = 500;

/**
 * A list of suggestions under a text field, in the look of Obsidian's own: it opens when the field is focused or clicked
 * and shows everything; typing narrows it. Arrow keys move, Enter takes, Esc and leaving the field close it.
 * Returns what the "choose" button calls where there is no system dialog.
 */
export function attachPathSuggest(input: HTMLInputElement, options: PathSuggestOptions): { reveal: () => void } {
  let list: HTMLElement | null = null;
  let rows: HTMLElement[] = [];
  let shown: string[] = [];
  let selected = -1;
  let showAll = true;
  let gone: number | null = null;
  let scope: Scope | null = null;

  // The field may sit in a pop-out window, which has its own window object.
  const win = () => input.ownerDocument.defaultView ?? window;
  const close = () => {
    list?.remove();
    list = null;
    rows = [];
    shown = [];
    selected = -1;
    if (gone !== null) win().clearInterval(gone);
    gone = null;
    input.ownerDocument.removeEventListener("scroll", closeOnScroll, true);
    if (scope) options.app.keymap.popScope(scope);
    scope = null;
    win().removeEventListener("resize", close);
  };

  // The list itself scrolls too; only the page behind it moves the field away.
  const closeOnScroll = (event: Event) => {
    const target = event.target as Node | null;
    if (!(target !== null && target.instanceOf(Node) && list?.contains(target))) close();
  };

  const mark = (index: number) => {
    rows[selected]?.removeClass("is-selected");
    selected = index;
    rows[selected]?.addClass("is-selected");
    rows[selected]?.scrollIntoView({ block: "nearest" });
  };

  const choose = (entry: string) => {
    input.value = entry;
    // As if typed and left: the field's own handling saves it.
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
  };

  // Keys go through a scope pushed on Obsidian's keymap (as its own suggestions do), so Esc closes only the list and not the dialog under it.
  const keys = (): Scope => {
    const scope = new Scope(options.app.scope);
    scope.register([], "Escape", () => (close(), false));
    scope.register([], "ArrowDown", () => (mark(moveSelection(selected, 1, shown.length)), false));
    scope.register([], "ArrowUp", () => (mark(moveSelection(selected, -1, shown.length)), false));
    scope.register([], "Enter", () => {
      if (selected < 0 || shown[selected] === undefined) return true;
      choose(shown[selected]!);
      return false;
    });
    return scope;
  };

  const render = () => {
    const all = options.entries();
    shown = suggestedEntries(all, input.value, showAll);
    if (all.length > 0 && shown.length === 0) return close();
    if (!list) {
      list = input.ownerDocument.body.createDiv({ cls: "suggestion-container classbinder-suggest", attr: { role: "listbox" } });
      const box = input.getBoundingClientRect();
      // Grows to the left from the field's right edge: the fields sit at the right of their rows.
      const edge = input.ownerDocument.documentElement.clientWidth - box.right;
      list.setCssProps({ "--classbinder-suggest-right": `${edge}px`, "--classbinder-suggest-top": `${box.bottom + 4}px`, "--classbinder-suggest-width": `${box.width}px` });
      input.ownerDocument.addEventListener("scroll", closeOnScroll, true);
      scope = keys();
      options.app.keymap.pushScope(scope);
      win().addEventListener("resize", close);
      // The administration is drawn again after some changes and takes the field away without a blur.
      gone = win().setInterval(() => !input.isConnected && close(), GONE_CHECK_MS);
    }
    list.empty();
    rows = [];
    const inner = list.createDiv({ cls: "suggestion" });
    if (all.length === 0) {
      inner.createDiv({ cls: "classbinder-suggest-empty", text: options.emptyText });
      return;
    }
    shown.forEach((entry) => {
      const row = inner.createDiv({ cls: "suggestion-item", text: entry, attr: { role: "option" } });
      // mousedown, and no focus change: the field keeps the focus until the entry is taken.
      row.addEventListener("mousedown", (event) => {
        event.preventDefault();
        choose(entry);
      });
      rows.push(row);
    });
    mark(shown.length > 0 ? 0 : -1);
  };

  const open = () => {
    showAll = true;
    render();
  };
  // No "focus" here: a dialog focuses its first field and the list would pop up unasked.
  const openFor = (action: Parameters<typeof opensList>[0]) => opensList(action) && !list && open();
  input.addEventListener("click", () => openFor("click"));
  input.addEventListener("keydown", (event) => event.key === "ArrowDown" && openFor("arrow-down"));
  input.addEventListener("beforeinput", () => (showAll = false));
  input.addEventListener("input", () => (list || !showAll) && render());
  input.addEventListener("blur", close);
  return {
    reveal: () => {
      input.focus();
      open();
    },
  };
}
