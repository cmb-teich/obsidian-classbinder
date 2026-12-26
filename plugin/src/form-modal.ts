import { Modal, Setting, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import { addPathField } from "./path-field.js";
import { styleButton } from "./admin-rows.js";

const text = messages.plugin;

export interface FormField {
  key: string;
  label: string;
  /** A function when the text depends on other fields (it gets a reader of their current values). */
  description?: string | ((value: (key: string) => string) => string);
  /** "note": a line of text without a control (the description), e.g. a hint under a list. */
  /** "checklist": several of `options`; the value holds the chosen ones, one per line. */
  kind: "text" | "textarea" | "date" | "select" | "checklist" | "note";
  value: string;
  placeholder?: string;
  /** For "select": value and label. */
  options?: readonly (readonly [string, string])[];
  /** For "text": the keyboard on touch devices, e.g. "decimal" for numbers. */
  inputMode?: "decimal" | "numeric";
  /** For "text": a unit shown behind the field ("%"), and named in the label for screen readers. */
  unit?: string;
  /** For "text": checked while typing; a message marks the field at once instead of only on saving. */
  check?: (value: string) => string | null;
  /** For "text": a place on the disk, with the list of vault folders, the choose button and ✕ of every path in the plugin. */
  path?: { chooseTitle: string; clearTooltip: string };
  /** Shown only while another field (a select) has this value. */
  showWhen?: { key: string; value: string | readonly string[] };
  /** Shown only while this is true for the current values (for conditions on more than one field). */
  visibleWhen?: (value: (key: string) => string) => boolean;
}

/** What a form answers when it cannot save: a message, or a message that belongs to one field (shown under it, the field focused). */
export type FormProblem = string | { field: string; message: string };

/** A second main action next to the first, e.g. "Als PDF speichern" beside "Drucken …". */
export interface SecondAction {
  label: string;
  icon: string;
  run: (values: Record<string, string>) => Promise<FormProblem | null>;
  /** Shown only while this is true for the current values (it gets a reader of them). */
  visible?: (value: (key: string) => string) => boolean;
}

/**
 * A small form in a modal: one row per field, the error under the fields and two buttons.
 * `onSubmit` returns an error to show, or null to close.
 */
export class FormModal extends Modal {
  private readonly values: Record<string, string> = {};
  private fieldRows = new Map<string, { row: HTMLElement; control: HTMLElement | null }>();
  /** The row of the buttons: the error stands before it unless it belongs to a field. */
  private errorHome: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly title: string,
    private readonly fields: readonly FormField[],
    private readonly submitLabel: string,
    private readonly onSubmit: (values: Record<string, string>) => Promise<FormProblem | null>,
    /** A further action at the left of the buttons, e.g. "Leistung löschen"; it closes the form first. */
    private readonly extra?: { label: string; onClick: () => void },
    /** Lucide icon of the main button. */
    private readonly submitIcon?: string,
    /** The first focus goes to the main button, so Enter creates at once (dialogs whose first field is a folder). */
    private readonly focusSubmit = false,
    /** Another action next to the main one (accent colour); either may be shown only for some values. */
    private readonly more?: { second?: SecondAction; mainVisible?: (value: (key: string) => string) => boolean },
  ) {
    super(app);
    for (const f of fields) this.values[f.key] = f.value;
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(this.title);
    contentEl.addClass("classbinder-modal");
    const error = createDiv({ cls: "classbinder-error-text", attr: { role: "alert" } });
    let first: HTMLElement | null = null;
    const conditional: { el: HTMLElement; visible: (value: (key: string) => string) => boolean }[] = [];
    const dependent: { el: HTMLElement; when: { key: string; value: string | readonly string[] } }[] = [];
    const current = (key: string) => this.values[key] ?? this.fields.find((f) => f.key === key)?.value ?? "";
    const described: { setting: Setting; describe: (value: (key: string) => string) => string }[] = [];
    const placed = new Map<string, { row: HTMLElement; control: HTMLElement | null }>();
    let secondButton: HTMLElement | null = null;
    let mainButton: HTMLElement | null = null;
    const updateVisible = () => {
      const second = this.more?.second;
      if (second?.visible && secondButton) secondButton.toggleClass("classbinder-hidden", !second.visible(current));
      if (this.more?.mainVisible && mainButton) mainButton.toggleClass("classbinder-hidden", !this.more.mainVisible(current));
      for (const d of described) d.setting.setDesc(d.describe(current));
      for (const d of dependent) d.el.toggleClass("classbinder-hidden", ![d.when.value].flat().includes(current(d.when.key)));
      for (const d of conditional) d.el.toggleClass("classbinder-hidden", !d.visible(current));
    };
    for (const field of this.fields) {
      const setting = new Setting(contentEl).setName(field.label);
      if (field.showWhen) dependent.push({ el: setting.settingEl, when: field.showWhen });
      if (field.visibleWhen) conditional.push({ el: setting.settingEl, visible: field.visibleWhen });
      if (typeof field.description === "function") described.push({ setting, describe: field.description });
      else if (field.description) setting.setDesc(field.description);
      const control = this.addControl(setting, field, error, updateVisible);
      placed.set(field.key, { row: setting.settingEl, control });
      first ??= control;
    }
    updateVisible();
    contentEl.appendChild(error);
    this.fieldRows = placed;
    let submitButton: HTMLElement | null = null;
    const buttons = new Setting(contentEl);
    this.errorHome = buttons.settingEl;
    if (this.extra) {
      const { label, onClick } = this.extra;
      buttons.addButton((b) =>
        b.setButtonText(label).setWarning().onClick(() => {
          this.close();
          onClick();
        }),
      );
      buttons.settingEl.addClass("classbinder-buttons-split");
    }
    buttons.addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()));
    if (this.more?.second) {
      const second = this.more.second;
      buttons.addButton((b) => {
        secondButton = b.buttonEl;
        b.onClick(() => void this.submit(error, second.run));
        styleButton(b.buttonEl, second.label, second.icon, false);
      });
    }
    buttons
      .addButton((b) => {
        submitButton = b.buttonEl;
        mainButton = b.buttonEl;
        b.onClick(() => void this.submit(error));
        if (this.submitIcon) styleButton(b.buttonEl, this.submitLabel, this.submitIcon, true);
        else b.setButtonText(this.submitLabel).setCta();
      });
    updateVisible();
    window.setTimeout(() => (this.focusSubmit ? submitButton : (first ?? submitButton))?.focus(), 0);
  }

  /** The control for one field; returns the element that takes the first focus, or null where none should (a path field would open its list). */
  private addControl(setting: Setting, field: FormField, error: HTMLElement, updateVisible: () => void): HTMLElement | null {
    if (field.kind === "checklist") return this.addChecklist(setting, field);
    if (field.kind === "note") return null;
    if (field.kind === "select") return this.addSelect(setting, field, updateVisible);
    if (field.kind === "textarea") return this.addTextArea(setting, field, error);
    if (field.path) return this.addPathField(setting, field, error);
    return this.addTextField(setting, field, error);
  }

  private addChecklist(setting: Setting, field: FormField): HTMLElement | null {
    let first: HTMLElement | null = null;
    setting.settingEl.addClass("classbinder-setting-stacked");
    const group = setting.controlEl.createDiv({ cls: "classbinder-checklist", attr: { role: "group", "aria-label": field.label } });
    const chosen = new Set(field.value.split("\n").filter(Boolean));
    for (const [value, label] of field.options ?? []) {
      const row = group.createEl("label", { cls: "classbinder-check" });
      const box = row.createEl("input", { type: "checkbox" });
      box.checked = chosen.has(value);
      row.createSpan({ text: label });
      box.addEventListener("change", () => {
        if (box.checked) chosen.add(value);
        else chosen.delete(value);
        this.values[field.key] = (field.options ?? []).map(([v]) => v).filter((v) => chosen.has(v)).join("\n");
      });
      first ??= box;
    }
    return first;
  }

  private addSelect(setting: Setting, field: FormField, updateVisible: () => void): HTMLElement | null {
    let first: HTMLElement | null = null;
    setting.addDropdown((d) => {
      for (const [value, label] of field.options ?? []) d.addOption(value, label);
      d.setValue(field.value).onChange((v) => {
        this.values[field.key] = v;
        updateVisible();
      });
      first = d.selectEl;
    });
    return first;
  }

  private addTextArea(setting: Setting, field: FormField, error: HTMLElement): HTMLElement | null {
    let first: HTMLElement | null = null;
    setting.settingEl.addClass("classbinder-setting-stacked");
    setting.addTextArea((t) => {
      t.setValue(field.value).setPlaceholder(field.placeholder ?? "").onChange((v) => (this.values[field.key] = v));
      t.inputEl.rows = 6;
      t.inputEl.setAttr("aria-label", field.label);
      // Cmd/Ctrl+Enter submits; Enter alone starts a new line.
      t.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void this.submit(error);
      });
      first = t.inputEl;
    });
    return first;
  }

  private addPathField(setting: Setting, field: FormField, error: HTMLElement): null {
    const input = addPathField(setting, {
      app: this.app,
      value: field.value,
      ...(field.placeholder ? { placeholder: field.placeholder } : {}),
      kind: "folder",
      suggestFromVault: true,
      chooseTitle: field.path!.chooseTitle,
      where: "anywhere",
      keepInsideAsVaultPath: true,
      clearTooltip: field.path!.clearTooltip,
      onChange: (value) => void (this.values[field.key] = value),
    }).inputEl;
    // Typed text counts at once, e.g. when Enter submits before the field was left.
    input.addEventListener("input", () => void (this.values[field.key] = input.value));
    input.setAttr("aria-label", field.label);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !activeDocument.querySelector(".classbinder-suggest")) void this.submit(error);
    });
    // Not the first focus: it would open the list of folders as the dialog opens.
    return null;
  }

  private addTextField(setting: Setting, field: FormField, error: HTMLElement): HTMLElement | null {
    let first: HTMLElement | null = null;
    setting.addText((t) => {
      t.inputEl.type = field.kind === "date" ? "date" : "text";
      t.setValue(field.value).setPlaceholder(field.placeholder ?? "").onChange((v) => {
        this.values[field.key] = v;
        const problem = field.check?.(v) ?? null;
        t.inputEl.toggleClass("is-invalid", problem !== null);
        t.inputEl.setAttr("aria-invalid", String(problem !== null));
        error.setText(problem ?? "");
      });
      t.inputEl.setAttr("aria-label", field.unit ? `${field.label} (${field.unit})` : field.label);
      if (field.inputMode) t.inputEl.setAttr("inputmode", field.inputMode);
      // Enter submits, unless it picks an open suggestion.
      t.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") void this.submit(error);
      });
      first = t.inputEl;
    });
    if (field.unit) setting.controlEl.createSpan({ cls: "classbinder-unit", text: field.unit });
    return first;
  }

  private async submit(error: HTMLElement, run: (values: Record<string, string>) => Promise<FormProblem | null> = this.onSubmit): Promise<void> {
    const problem = await run({ ...this.values });
    if (problem === null) this.close();
    else this.showProblem(error, problem);
  }

  /** The message under its field, the field in view and focused; a message without a field stands above the buttons. */
  private showProblem(error: HTMLElement, problem: Exclude<FormProblem, null>): void {
    const { field, message } = typeof problem === "string" ? { field: undefined, message: problem } : problem;
    error.setText(message);
    const target = field === undefined ? undefined : this.fieldRows.get(field);
    if (target) {
      target.row.after(error);
      (target.control ?? target.row).scrollIntoView({ block: "center" });
      target.control?.focus();
    } else this.errorHome?.before(error);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** A question before a step that removes data; the button names the step ("Fach entfernen"), Cancel keeps everything. */
export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private readonly title: string,
    private readonly lines: readonly string[],
    private readonly confirmLabel: string,
    private readonly onConfirm: () => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.title);
    this.contentEl.addClass("classbinder-modal");
    for (const line of this.lines) this.contentEl.createEl("p", { text: line });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) =>
        b
          .setButtonText(this.confirmLabel)
          .setWarning()
          .onClick(() => {
            this.close();
            void this.onConfirm();
          }),
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
