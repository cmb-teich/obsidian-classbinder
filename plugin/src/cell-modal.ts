import { Modal, Setting, type App } from "obsidian";
import { formatNumber, messages, type Category, type Entry, type GradeScale } from "../../src/core/index.js";
import { isCategoryMark, rangeOf, resultOf } from "./marks.js";
import { PARTICIPATION, editStateOf, type EntryChange } from "./grade-book.js";

const text = messages.plugin;
const STATES = ["graded", "notGraded", "excused"] as const;

/** What the teacher changed in one cell: new state per entry ("invalid" blocks saving) and the manual grade of the category. */
export interface CellChanges {
  entries: Map<string, EntryChange | null | "invalid">;
  /** undefined: unchanged; null: back to the calculated value. */
  manualGrade: number | null | undefined;
}

export interface CellContext {
  /** Grades 1 to 6, or points 15 to 0 in Q1/Q2: the set category value follows the course, entries stay grades. */
  scale: GradeScale;
  studentLabel: string;
  category: Category;
  /** Entries of this student in this category, oldest first. */
  entries: readonly Entry[];
  /** What the area calculates, e.g. "2,3 (81 %)" in the percent way. */
  calculated: string;
  /** The calculated grade alone ("2,3"), the placeholder of the field. */
  calculatedGrade: string;
  manualGrade: number | null;
  /** Lesson marks are changed in "Stunde benoten", not here. */
  isLessonCategory: boolean;
  shortDate: (iso: string) => string;
  /** The name of the entry as its column header has it: "SL 1 · Klausur", or just "SL 1". */
  titleOf: (entry: Entry) => string;
  /** "74,0 % → 3" for points and percent; empty for grades or without grade key. */
  preview: (entry: Entry, change: EntryChange) => string;
  /** Grades and Notenpunkte with one decimal (profile). */
  allowsDecimals: boolean;
  /** Inputs the course offers: Notenpunkte only in Q1/Q2. */
  inputs: readonly Entry["scale"][];
  /** Starts "Leistung hinzufügen" for this category: a grade typed below would only replace the calculation. */
  addAssessment?: () => void;
}


const parse = (raw: string) => (raw.trim() === "" ? Number.NaN : Number(raw.replace(",", ".")));

function isValid(change: EntryChange, allowsDecimals: boolean): boolean {
  if (change.status !== "graded") return true;
  if (change.value === undefined || !Number.isFinite(change.value)) return false;
  return resultOf(String(change.value), change.scale, change.max, allowsDecimals) !== null;
}

/** Click on a cell of the table: change the entries of one category or set the grade of the category. */
export class CellModal extends Modal {
  private readonly changes: CellChanges = { entries: new Map(), manualGrade: undefined };

  constructor(app: App, private readonly context: CellContext, private readonly onSave: (changes: CellChanges) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const c = this.context;
    this.setTitle(`${c.category.name} · ${c.studentLabel}`);
    contentEl.addClass("classbinder-modal");
    const error = contentEl.createDiv({ cls: "classbinder-error-text", attr: { role: "alert" } });

    if (c.isLessonCategory) {
      contentEl.createEl("p", { cls: "classbinder-muted", text: text.cellLessonHint });
    } else if (c.entries.length === 0) {
      const empty = new Setting(contentEl).setDesc(text.cellNoEntries);
      if (c.addAssessment) {
        const add = c.addAssessment;
        empty.addButton((b) =>
          b.setButtonText(text.cellNoEntriesButton).setCta().onClick(() => {
            this.close();
            add();
          }),
        );
      }
    } else {
      for (const entry of c.entries) this.entrySetting(contentEl, entry, error);
    }

    const unit = c.scale.unit;
    // An own grade is Handlungsspielraum of the participation only; one set earlier elsewhere stays valid and can only be removed.
    if (c.category.id === PARTICIPATION) this.ownGradeField(contentEl, error, unit);
    else if (c.manualGrade !== null) this.keptGradeField(contentEl, unit);
    contentEl.appendChild(error);

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => b.setButtonText(text.saveChanges).setCta().onClick(() => this.save(error)));
  }

  private keptGradeField(parent: HTMLElement, unit: "grade" | "points"): void {
    const c = this.context;
    const kept = new Setting(parent).setName(text.cellManual[unit]).setDesc(text.cellManualKept);
    kept.addText((t) => {
      t.setValue(formatNumber(c.manualGrade!));
      t.inputEl.setAttr("disabled", "true");
      t.inputEl.setAttr("aria-label", text.cellManual[unit]);
    });
    kept.addButton((b) =>
      b.setButtonText(text.cellManualRemove).onClick(() => {
        this.changes.manualGrade = null;
        b.setButtonText(text.cellManualRemoved);
        b.buttonEl.setAttr("disabled", "true");
      }),
    );
  }

  private ownGradeField(parent: HTMLElement, error: HTMLElement, unit: "grade" | "points"): void {
    const c = this.context;
    const manual = new Setting(parent).setName(text.cellManual[unit]).setDesc(text.cellManualDescription(c.calculated, unit));
    manual.addText((t) => {
      t.inputEl.inputMode = "decimal";
      t.inputEl.addClass("classbinder-number");
      t.inputEl.setAttr("aria-label", text.cellManual[unit]);
      t.setPlaceholder(c.calculatedGrade || c.calculated).setValue(c.manualGrade === null ? "" : formatNumber(c.manualGrade));
      t.onChange((raw) => {
        const grade = parse(raw);
        const valid = raw.trim() === "" || isCategoryMark(c.scale, grade);
        t.inputEl.toggleAttribute("aria-invalid", !valid);
        error.setText(valid ? "" : text.cellManualInvalid[unit]);
        if (raw.trim() === "") this.changes.manualGrade = c.manualGrade === null ? undefined : null;
        else this.changes.manualGrade = valid ? grade : Number.NaN;
      });
    });
  }

  private entrySetting(parent: HTMLElement, entry: Entry, error: HTMLElement): void {
    const state = editStateOf(entry);
    const date = entry.date ? this.context.shortDate(entry.date) : "";
    const setting = new Setting(parent).setName(this.context.titleOf(entry) || this.context.category.name);
    setting.settingEl.addClass("classbinder-entry-setting");
    const preview = setting.descEl.createSpan({ cls: "classbinder-preview", attr: { "aria-live": "polite" } });
    let valueInput!: HTMLInputElement;
    let maxInput!: HTMLInputElement;
    let maxLabel!: HTMLElement;

    const refresh = () => {
      const graded = state.status === "graded";
      valueInput.disabled = !graded;
      maxLabel.toggleClass("classbinder-hidden", state.scale !== "points" || !graded);
      const valid = isValid(state, this.context.allowsDecimals);
      valueInput.toggleAttribute("aria-invalid", graded && !valid);
      const unchanged = JSON.stringify(state) === JSON.stringify(editStateOf(entry));
      if (unchanged) this.changes.entries.delete(entry.id);
      else this.changes.entries.set(entry.id, valid ? { ...state } : "invalid");
      const shown = state.status !== "graded" ? "" : !valid ? this.rangeText(state) : this.context.preview(entry, state);
      preview.setText([date, shown].filter(Boolean).join(" · "));
      preview.toggleClass("classbinder-error-text", graded && !valid);
      error.setText("");
    };

    setting.addDropdown((d) => {
      for (const st of STATES) d.addOption(st, st === "graded" ? text.graded : text.status[st]);
      d.selectEl.setAttr("aria-label", text.entryStatus);
      d.setValue(state.status).onChange((v) => {
        state.status = v as EntryChange["status"];
        if (state.status !== "graded") state.value = undefined;
        refresh();
      });
    });
    setting.addDropdown((d) => {
      // An entry keeps its input even where the course no longer offers it.
      for (const scale of new Set([...this.context.inputs, entry.scale])) d.addOption(scale, text.inputs[scale]);
      d.selectEl.setAttr("aria-label", text.input);
      d.setValue(state.scale).onChange((v) => {
        state.scale = v as Entry["scale"];
        state.max = state.scale === "points" ? state.max ?? (entry.scale === "points" ? entry.max : undefined) : undefined;
        refresh();
      });
    });
    setting.addText((t) => {
      valueInput = t.inputEl;
      t.inputEl.inputMode = "decimal";
      t.inputEl.addClass("classbinder-number");
      t.inputEl.setAttr("aria-label", text.cellValueLabel(this.context.category.name));
      t.setValue(state.value === undefined ? "" : formatNumber(state.value));
      t.onChange((raw) => {
        state.value = parse(raw);
        refresh();
      });
    });
    maxLabel = setting.controlEl.createEl("label", { cls: "classbinder-max" });
    maxLabel.createSpan({ cls: "classbinder-muted", text: text.ofLabel });
    maxInput = maxLabel.createEl("input", { type: "text", cls: "classbinder-number", attr: { inputmode: "decimal", "aria-label": text.maxPoints } });
    maxInput.value = state.max === undefined ? "" : formatNumber(state.max);
    maxInput.addEventListener("input", () => {
      state.max = parse(maxInput.value);
      refresh();
    });
    setting.addExtraButton((b) => {
      b.setIcon("trash-2").setTooltip(text.deleteEntry).onClick(() => {
        this.changes.entries.set(entry.id, null);
        setting.settingEl.addClass("classbinder-deleted");
        setting.setDisabled(true);
      });
    });
    refresh();
  }

  private rangeText(state: EntryChange): string {
    return rangeOf(state.scale, state.max, this.context.allowsDecimals);
  }

  private save(error: HTMLElement): void {
    const invalid = [...this.changes.entries.values()].some((v) => v === "invalid") || Number.isNaN(this.changes.manualGrade);
    if (invalid) {
      error.setText(text.cellInvalid);
      return;
    }
    this.close();
    this.onSave(this.changes);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
