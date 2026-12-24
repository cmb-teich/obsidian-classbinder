import { Modal, Setting, type App } from "obsidian";
import { messages, type Category, type Entry, shownDecimal } from "../../src/core/index.js";
import { cleanTopic, fieldsOfTopic, isAutoKind, TOPIC_MAX } from "./topic.js";

const text = messages.plugin;

export type InputScale = Entry["scale"];

export interface AssessmentSetup {
  categoryId: string;
  /** "SL 2", "T1.3": which single assessment it is, as the table names it. */
  label: string;
  /** Date key of an assessment already held: its results are completed or changed; null for a new one. */
  occasion: string | null;
  /** "Klassenarbeit" for the written category, otherwise none; with a typed addition that reads differently, the addition. */
  kind: string;
  /** Only a typed addition that reads like an automatic word ("Klausur"). */
  addition?: string;
  date: string;
  scale: InputScale;
  max: number | undefined;
}

/** One single assessment of a category, as the table shows it: held (with its date, scale and maximum) or still open. */
export interface Slot {
  label: string;
  /** null: planned and not yet written, or a further one beyond the plan. */
  occasion: string | null;
  date?: string;
  scale?: InputScale;
  max?: number;
  isExtra?: boolean;
  /** The kind of an assessment held, as stored. */
  kind?: string;
  /** Its addition as shown (stored in kind or addition). */
  topic?: string;
}

/** One choice per category; the written category (percent values) is offered as class test. */
interface Choice {
  key: string;
  label: string;
  categoryId: string;
  kind: string;
}

function choicesOf(categories: readonly Category[], isExam: boolean): Choice[] {
  return categories.map((c) => {
    if (c.scale === "grade") return { key: c.id, label: c.name, categoryId: c.id, kind: "" };
    return isExam
      ? { key: c.id, label: text.exam, categoryId: c.id, kind: text.exam }
      : { key: c.id, label: text.classTestOption(c.name), categoryId: c.id, kind: text.classTest };
  });
}

const slotText = (s: Slot) =>
  s.isExtra
    ? text.slotExtra(s.label)
    : s.occasion === null
      ? text.slotOpen(s.label)
      : [text.slotHeld(s.label, s.date ? shortDay(s.date) : ""), s.topic].filter(Boolean).join(" · ");
const shortDay = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

/** Step 1 of "Leistung hinzufügen": which assessment, when, and how it is entered. Step 2 is the list in the view. */
export class AssessmentModal extends Modal {
  private readonly setup: AssessmentSetup;
  private readonly choices: Choice[];

  constructor(
    app: App,
    /** Active categories without the lesson category (participation). */
    categories: readonly Category[],
    /** Points, percent, grade; in Q1/Q2 also Notenpunkte. */
    private readonly inputs: readonly InputScale[],
    today: string,
    private readonly onConfirm: (setup: AssessmentSetup) => void,
    /** Category chosen first, e.g. when coming from an empty cell. */
    preselected?: string,
    /** Held, open and one further single assessment per category; the first open one is chosen unless `slotLabel` names another. */
    private readonly slots: ReadonlyMap<string, readonly Slot[]> = new Map(),
    slotLabel?: string,
  ) {
    super(app);
    // Notenpunkte are offered only in Q1/Q2, where written work is a Klausur.
    this.choices = choicesOf(categories, inputs.includes("mark"));
    const first = this.choices.find((c) => c.categoryId === preselected) ?? this.choices[0];
    this.today = today;
    this.setup = { categoryId: first?.categoryId ?? "", label: "", occasion: null, kind: first?.kind ?? "", date: today, scale: "points", max: undefined };
    this.defaultKind = first?.kind ?? "";
    this.pick(this.slotsOf(this.setup.categoryId).find((s) => s.label === slotLabel) ?? this.firstOpen(this.setup.categoryId));
  }

  private readonly today: string;
  /** Class test or exam for the written category, otherwise no addition. */
  private defaultKind = "";
  /** What the addition field shows. */
  private topicText = "";
  private refresh: () => void = () => {};

  private slotsOf(categoryId: string): readonly Slot[] {
    return this.slots.get(categoryId) ?? [];
  }

  private firstOpen(categoryId: string): Slot | undefined {
    const all = this.slotsOf(categoryId);
    return all.find((s) => s.occasion === null) ?? all.at(-1);
  }

  /** A held one brings its date, scale and maximum; a new one starts today. */
  private pick(slot: Slot | undefined): void {
    this.setup.label = slot?.label ?? "";
    this.setup.occasion = slot?.occasion ?? null;
    if (slot?.occasion) {
      this.setup.kind = slot.kind ?? this.setup.kind;
      this.topicText = slot.topic ?? "";
      this.setup.date = slot.date ?? this.setup.date;
      this.setup.scale = slot.scale ?? this.setup.scale;
      this.setup.max = slot.max;
    } else if (this.setup.occasion === null) {
      this.setup.kind = this.defaultKind;
      this.topicText = "";
      this.setup.date = this.setup.date || this.today;
    }
  }

  onOpen(): void {
    this.setTitle(text.assessmentTitle);
    const { contentEl } = this;
    contentEl.addClass("classbinder-modal");
    new Setting(contentEl)
      .setName(text.what)
      .setDesc(text.whatDescription)
      .addDropdown((d) => {
        for (const c of this.choices) d.addOption(c.key, c.label);
        d.setValue(this.setup.categoryId);
        d.onChange((key) => {
          const choice = this.choices.find((c) => c.key === key)!;
          this.setup.categoryId = choice.categoryId;
          this.setup.kind = choice.kind;
          this.topicText = "";
          this.defaultKind = choice.kind;
          this.pick(this.firstOpen(choice.categoryId));
          this.refresh();
        });
      });
    const which = new Setting(contentEl).setName(text.whichAssessment);
    const whichSelect = which.controlEl.createEl("select", { cls: "dropdown", attr: { "aria-label": text.whichAssessment } });
    whichSelect.addEventListener("change", () => {
      this.pick(this.slotsOf(this.setup.categoryId)[Number(whichSelect.value)]);
      this.refresh();
    });
    let dateInput: HTMLInputElement | undefined;
    new Setting(contentEl).setName(text.date).addText((t) => {
      t.inputEl.type = "date";
      dateInput = t.inputEl;
      t.setValue(this.setup.date).onChange((v) => (this.setup.date = v));
    });
    let topicInput: HTMLInputElement | undefined;
    new Setting(contentEl)
      .setName(text.topic)
      .setDesc(text.topicDescription)
      .addText((t) => {
        topicInput = t.inputEl;
        t.inputEl.maxLength = TOPIC_MAX;
        // The class test or exam is no addition: the field stays empty for it, and empty keeps it.
        t.setPlaceholder(text.topicPlaceholder).setValue(this.topicText).onChange((v) => (this.topicText = v));
      });
    let maxSetting: Setting | undefined;
    let scaleSelect: HTMLSelectElement | undefined;
    new Setting(contentEl).setName(text.input).addDropdown((d) => {
      for (const scale of this.inputs) d.addOption(scale, text.inputs[scale]);
      scaleSelect = d.selectEl;
      d.setValue(this.setup.scale).onChange((v) => {
        this.setup.scale = v as InputScale;
        maxSetting?.settingEl.toggleClass("classbinder-hidden", v !== "points");
      });
    });
    let maxInput: HTMLInputElement | undefined;
    maxSetting = new Setting(contentEl).setName(text.maxPoints).addText((t) => {
      t.inputEl.inputMode = "decimal";
      t.inputEl.addClass("classbinder-number");
      maxInput = t.inputEl;
      t.onChange((v) => {
        const value = Number(v.replace(",", "."));
        this.setup.max = v.trim() !== "" && Number.isFinite(value) ? value : undefined;
        error.setText("");
      });
      window.setTimeout(() => t.inputEl.focus(), 0);
    });
    // A held assessment keeps its date, scale and maximum here; they change in its column header.
    this.refresh = () => {
      const all = this.slotsOf(this.setup.categoryId);
      whichSelect.empty();
      all.forEach((s, i) => whichSelect.createEl("option", { value: String(i), text: slotText(s) }));
      whichSelect.value = String(Math.max(0, all.findIndex((s) => s.label === this.setup.label && s.occasion === this.setup.occasion)));
      which.settingEl.toggleClass("classbinder-hidden", all.length === 0);
      const isHeld = this.setup.occasion !== null;
      which.setDesc(isHeld ? text.whichHeldDescription : "");
      if (topicInput) topicInput.value = this.topicText;
      if (dateInput) {
        dateInput.value = this.setup.date;
        dateInput.disabled = isHeld;
      }
      if (scaleSelect) {
        scaleSelect.value = this.setup.scale;
        scaleSelect.disabled = isHeld;
      }
      if (maxInput) {
        maxInput.value = this.setup.max === undefined ? "" : shownDecimal(String(this.setup.max));
        maxInput.disabled = isHeld;
      }
      maxSetting?.settingEl.toggleClass("classbinder-hidden", this.setup.scale !== "points");
      error.setText("");
    };
    const error = contentEl.createDiv({ cls: "classbinder-error-text", attr: { role: "alert" } });
    this.refresh();
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => b.setButtonText(text.enterResults).setCta().onClick(() => this.confirm(error)));
    this.scope.register([], "Enter", (event) => {
      event.preventDefault();
      this.confirm(error);
    });
  }

  private confirm(error: HTMLElement): void {
    const needsMax = this.setup.scale === "points";
    if (needsMax && (this.setup.max === undefined || this.setup.max <= 0)) {
      error.setText(text.maxPointsInvalid);
      return;
    }
    const topic = cleanTopic(this.topicText);
    if (topic.length > TOPIC_MAX) {
      error.setText(text.topicTooLong(TOPIC_MAX));
      return;
    }
    this.close();
    // Empty keeps the automatic word of the written category (class test, exam) and drops other earlier text.
    const autoKind = this.setup.occasion === null ? this.defaultKind : isAutoKind(this.setup.kind) ? this.setup.kind : "";
    const { kind = "", addition } = fieldsOfTopic(topic, autoKind);
    this.onConfirm({ ...this.setup, kind, ...(addition === undefined ? {} : { addition }), max: needsMax ? this.setup.max : undefined });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
