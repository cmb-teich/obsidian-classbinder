/**
 * A small stand-in for the parts of Obsidian's interface that the forms use: elements that remember what was
 * created in them, settings with their controls, and modals. It lets a test see which rows and controls a form builds.
 */
type Options = string | { text?: string; cls?: string | string[]; type?: string; attr?: Record<string, string>; value?: string };

export class FakeEl {
  readonly children: FakeEl[] = [];
  readonly classes = new Set<string>();
  readonly attrs: Record<string, string> = {};
  readonly listeners = new Map<string, ((event: unknown) => void)[]>();
  textContent = "";
  value = "";
  checked = false;
  type = "";
  rows = 0;
  inputMode = "";
  parent: FakeEl | null = null;
  constructor(readonly tag: string, parent?: FakeEl) {
    parent?.children.push(this);
    this.parent = parent ?? null;
  }
  /** Moves `node` to just behind this element, as the DOM does. */
  after(node: FakeEl) {
    this.place(node, 1);
  }
  before(node: FakeEl) {
    this.place(node, 0);
  }
  private place(node: FakeEl, offset: number) {
    const list = this.parent!.children;
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
    node.parent = this.parent;
    list.splice(list.indexOf(this) + offset, 0, node);
  }
  createEl(tag: string, options: Options = {}): FakeEl {
    const el = new FakeEl(tag, this);
    const o = typeof options === "string" ? { text: options } : options;
    if (o.text) el.textContent = o.text;
    if (o.cls) for (const c of [o.cls].flat()) el.classes.add(c);
    if (o.type) el.type = o.type;
    if (o.value) el.value = o.value;
    Object.assign(el.attrs, o.attr ?? {});
    return el;
  }
  createDiv(options: Options = {}) {
    return this.createEl("div", options);
  }
  createSpan(options: Options = {}) {
    return this.createEl("span", options);
  }
  appendChild(child: FakeEl) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  addClass(c: string) {
    this.classes.add(c);
  }
  removeClass(c: string) {
    this.classes.delete(c);
  }
  toggleClass(c: string, on: boolean) {
    if (on) this.classes.add(c);
    else this.classes.delete(c);
  }
  hasClass(c: string) {
    return this.classes.has(c);
  }
  setAttr(name: string, value: string) {
    this.attrs[name] = value;
  }
  toggleAttribute(name: string, force: boolean) {
    if (force) this.attrs[name] = "";
    else delete this.attrs[name];
  }
  setText(text: string) {
    this.textContent = text;
  }
  empty() {
    this.children.length = 0;
    this.textContent = "";
  }
  addEventListener(name: string, fn: (event: unknown) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
  }
  focus() {
    focused.el = this;
  }
  scrollIntoView(_options?: unknown) {
    scrolled.els.push(this);
  }
  /** Fires the listeners of an event, e.g. "change" or "click". */
  fire(name: string, event: object = {}) {
    for (const fn of this.listeners.get(name) ?? []) fn({ ...event });
  }
  /** Every element below this one, in document order. */
  all(): FakeEl[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
}

export const focused: { el: FakeEl | null } = { el: null };
export const scrolled: { els: FakeEl[] } = { els: [] };

class Component {
  constructor(readonly el: FakeEl) {}
}

export class FakeSetting {
  readonly settingEl: FakeEl;
  readonly infoEl: FakeEl;
  readonly controlEl: FakeEl;
  readonly descEl: FakeEl;
  name = "";
  description = "";
  constructor(parent: FakeEl) {
    this.settingEl = parent.createDiv({ cls: "setting-item" });
    this.infoEl = this.settingEl.createDiv({ cls: "setting-item-info" });
    this.descEl = this.infoEl.createDiv({ cls: "setting-item-description" });
    this.controlEl = this.settingEl.createDiv({ cls: "setting-item-control" });
    settingsOf.set(this.settingEl, this);
  }
  setName(name: string) {
    this.name = name;
    return this;
  }
  setDesc(description: string) {
    this.description = description;
    return this;
  }
  setClass(c: string) {
    this.settingEl.addClass(c);
    return this;
  }
  addText(build: (t: unknown) => void) {
    const input = this.controlEl.createEl("input", { type: "text" });
    const t = {
      inputEl: input,
      setValue(v: string) {
        input.value = v;
        return t;
      },
      setPlaceholder(v: string) {
        input.attrs.placeholder = v;
        return t;
      },
      onChange(fn: (v: string) => void) {
        input.addEventListener("input", () => fn(input.value));
        return t;
      },
    };
    build(t);
    return this;
  }
  addTextArea(build: (t: unknown) => void) {
    const area = this.controlEl.createEl("textarea");
    const t = {
      inputEl: area,
      setValue(v: string) {
        area.value = v;
        return t;
      },
      setPlaceholder(v: string) {
        area.attrs.placeholder = v;
        return t;
      },
      onChange(fn: (v: string) => void) {
        area.addEventListener("input", () => fn(area.value));
        return t;
      },
    };
    build(t);
    return this;
  }
  addDropdown(build: (d: unknown) => void) {
    const select = this.controlEl.createEl("select");
    const options: [string, string][] = [];
    const d = {
      selectEl: select,
      options,
      addOption(value: string, label: string) {
        options.push([value, label]);
        return d;
      },
      setValue(v: string) {
        select.value = v;
        return d;
      },
      onChange(fn: (v: string) => void) {
        select.addEventListener("change", () => fn(select.value));
        return d;
      },
    };
    build(d);
    selectOptions.set(select, options);
    return this;
  }
  addButton(build: (b: unknown) => void) {
    const button = this.controlEl.createEl("button");
    const b = {
      buttonEl: button,
      setButtonText(v: string) {
        button.textContent = v;
        return b;
      },
      setCta() {
        return b;
      },
      setWarning() {
        return b;
      },
      setIcon() {
        return b;
      },
      setTooltip() {
        return b;
      },
      onClick(fn: () => void) {
        button.addEventListener("click", fn);
        return b;
      },
    };
    build(b);
    return this;
  }
  addToggle(build: (t: unknown) => void) {
    const box = this.controlEl.createEl("input", { type: "checkbox" });
    const t = {
      setValue(v: boolean) {
        box.checked = v;
        return t;
      },
      setTooltip() {
        return t;
      },
      onChange(fn: (v: boolean) => void) {
        box.addEventListener("change", () => fn(box.checked));
        return t;
      },
    };
    build(t);
    return this;
  }
  addExtraButton() {
    return this;
  }
}

const settingsOf = new WeakMap<FakeEl, FakeSetting>();
const selectOptions = new WeakMap<FakeEl, [string, string][]>();

export const optionsOf = (select: FakeEl): [string, string][] => selectOptions.get(select) ?? [];

export class FakeModal {
  static opened: FakeModal[] = [];
  readonly contentEl = new FakeEl("div");
  titleText = "";
  isOpen = false;
  constructor(readonly app: unknown) {}
  setTitle(title: string) {
    this.titleText = title;
  }
  open() {
    this.isOpen = true;
    FakeModal.opened.push(this);
    (this as unknown as { onOpen(): void }).onOpen();
  }
  close() {
    this.isOpen = false;
    (this as unknown as { onClose?(): void }).onClose?.();
  }
}

export interface Row {
  label: string;
  /** What the row holds: "text", "select", "checkbox", "textarea", "button". */
  controls: string[];
  description: string;
  setting: FakeSetting;
}

const kindOf = (el: FakeEl) => (el.tag === "input" ? el.type || "text" : el.tag);

/** The rows of any container (a group box of a page), in order. */
export function rowsIn(container: FakeEl): Row[] {
  return container
    .all()
    .map((c) => settingsOf.get(c))
    .filter((s): s is FakeSetting => s !== undefined)
    .map((s) => ({ label: s.name, controls: [], description: s.description, setting: s }));
}

/** The rows of a form, in order: its label and the controls it really contains. */
export function rowsOf(modal: FakeModal): Row[] {
  return modal.contentEl.children
    .map((c) => settingsOf.get(c))
    .filter((s): s is FakeSetting => s !== undefined)
    .map((s) => ({ label: s.name, controls: s.controlEl.all().filter((e) => ["input", "select", "textarea", "button"].includes(e.tag)).map(kindOf), description: s.description || s.descEl.all().map((e) => e.textContent).join(""), setting: s }));
}

/** Installs the globals that Obsidian provides to plugins. */
export function installGlobals(): void {
  const g = globalThis as Record<string, unknown>;
  g.createDiv = (options: Options = {}) => new FakeEl("div").createDiv(options);
  g.activeDocument = { querySelector: () => null };
  g.window = { setTimeout: (fn: () => void) => (fn(), 0), clearTimeout: () => undefined };
}

/** The module vi.mock("obsidian") returns for the forms. */
export function fakeObsidianModule(base: Record<string, unknown>) {
  class Notice {
    static shown: string[] = [];
    constructor(message: string) {
      Notice.shown.push(message);
    }
  }
  class Scope {}
  class Menu {}
  class AbstractInputSuggest {}
  return { ...base, Modal: FakeModal, Setting: FakeSetting, Notice, Scope, Menu, AbstractInputSuggest, setIcon: () => undefined, Component };
}
