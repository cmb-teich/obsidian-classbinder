/** The conversation view: one student's grade sheet as a calm screen page, for talks with the student. */
import { ItemView, Platform, setIcon, setTooltip, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { messages, shownDecimal } from "../../src/core/index.js";
import { renderLine } from "./charts.js";
import { neighbour, type ConversationData } from "./conversation.js";
import type { DataSheet } from "./data-sheet.js";
import { NoteEditor, type NoteContext } from "./conversation-notes.js";
import { PARTICIPATION } from "./grade-book.js";
import type { TrendPoint } from "./table-model.js";

const text = messages.plugin;
const c = messages.plugin.conversation;
export const CONVERSATION_VIEW = "classbinder-conversation";

/** What the view needs from the grades view: the open course, and the PDF export on the desktop. */
export interface ConversationSource {
  conversation(): ConversationData | null;
  exportSheet(studentId: string): void;
  noteContext(studentId: string): NoteContext | null;
}

interface State {
  studentId?: string;
}

const shortDate = (iso: string) => messages.format.shortDate(iso);

export class ConversationView extends ItemView {
  private studentId: string | null = null;

  constructor(leaf: WorkspaceLeaf, private readonly source: () => ConversationSource | null) {
    super(leaf);
  }

  getViewType(): string {
    return CONVERSATION_VIEW;
  }

  /** Never a name: the tab title is visible to everyone looking at the screen. */
  getDisplayText(): string {
    return c.tabTitle;
  }

  getIcon(): string {
    return "messages-square";
  }

  getState(): Record<string, unknown> {
    return { studentId: this.studentId ?? undefined };
  }

  async setState(state: State, result: ViewStateResult): Promise<void> {
    this.studentId = state.studentId ?? null;
    this.render();
    await super.setState(state, result);
  }

  async onOpen(): Promise<void> {
    this.registerDomEvent(this.contentEl, "keydown", (event) => {
      // instanceOf also holds for fields in a popout window, which has its own HTMLInputElement.
      const target = event.target as Node | null;
      if (target?.instanceOf(HTMLInputElement) || target?.instanceOf(HTMLTextAreaElement)) return;
      if (event.key === "ArrowRight") this.step(1);
      else if (event.key === "ArrowLeft") this.step(-1);
      else return;
      event.preventDefault();
    });
    // Grades may change in the table meanwhile; the page shows the current state whenever it gets the focus.
    this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => leaf === this.leaf && this.render()));
    this.render();
  }

  private data(): ConversationData | null {
    return this.source()?.conversation() ?? null;
  }

  private step(direction: 1 | -1): void {
    const data = this.data();
    if (!data || !this.studentId) return;
    this.studentId = neighbour(data.sheets.map((s) => s.studentId), this.studentId, direction) ?? null;
    this.render();
    this.contentEl.focus();
  }

  async onClose(): Promise<void> {
    await NoteEditor.flushAll();
  }

  render(): void {
    void NoteEditor.flushAll();
    const root = this.contentEl;
    root.empty();
    root.addClass("classbinder-conversation");
    root.setAttr("tabindex", "-1");
    const data = this.data();
    if (!data) return void root.createEl("p", { cls: "classbinder-muted", text: c.noCourse });
    if (data.sheets.length === 0) return void root.createEl("p", { cls: "classbinder-muted", text: c.empty });
    const index = Math.max(0, data.sheets.findIndex((s) => s.studentId === this.studentId));
    const sheet = data.sheets[index]!;
    this.studentId = sheet.studentId;

    this.renderBar(root, index, data.sheets.length, sheet);
    const page = root.createDiv({ cls: "classbinder-conversation-page" });
    this.renderHead(page, sheet, data);
    this.renderCategories(page, sheet);
    this.renderParticipation(page, data.trends.get(sheet.studentId) ?? [], sheet);
    this.renderDerivation(page, sheet);
    this.renderRemarks(page, sheet);
    this.renderNote(page, sheet);
  }

  private button(parent: HTMLElement, label: string, icon: string, onClick: () => void, options: { iconOnly?: boolean; pressed?: boolean } = {}): void {
    const el = parent.createEl("button", { cls: "classbinder-button", attr: { type: "button" } });
    setIcon(el.createSpan({ cls: "classbinder-button-icon" }), icon);
    if (options.iconOnly) {
      el.addClass("clickable-icon");
      el.setAttr("aria-label", label);
      setTooltip(el, label);
    } else el.createSpan({ text: label });
    if (options.pressed !== undefined) el.setAttr("aria-pressed", String(options.pressed));
    el.addEventListener("click", onClick);
  }

  private renderBar(root: HTMLElement, index: number, count: number, sheet: DataSheet): void {
    const bar = root.createDiv({ cls: "classbinder-toolbar classbinder-conversation-bar" });
    const nav = bar.createDiv({ cls: "classbinder-actions" });
    this.button(nav, c.previous, "chevron-left", () => this.step(-1), { iconOnly: true });
    nav.createSpan({ cls: "classbinder-muted", text: c.position(index + 1, count) });
    this.button(nav, c.next, "chevron-right", () => this.step(1), { iconOnly: true });
    const actions = bar.createDiv({ cls: "classbinder-actions" });
    if (Platform.isDesktopApp) {
      this.button(actions, c.pdf, "file-down", () => this.source()?.exportSheet(sheet.studentId));
      // Only in the main window; a page already in its own window needs no second one.
      if (this.containerEl.win === window) {
        this.button(actions, c.popout, "picture-in-picture-2", () => {
          this.app.workspace.moveLeafToPopout(this.leaf);
          // The page moves into the new window; drawing it again there drops this button.
          window.setTimeout(() => this.render(), 300);
        }, { iconOnly: true });
      }
    }
  }

  private renderHead(page: HTMLElement, sheet: DataSheet, data: ConversationData): void {
    const head = page.createDiv({ cls: "classbinder-conversation-head" });
    const who = head.createDiv();
    who.createEl("h1", { cls: "classbinder-conversation-name", text: sheet.name });
    who.createDiv({ cls: "classbinder-muted", text: data.course });
    who.createDiv({ cls: "classbinder-conversation-decimal", text: `${c.decimal(sheet.final.decimalLabel, sheet.final.decimal)} · ${c.averageInline(data.average.decimal)}` });
    const final = head.createDiv({ cls: "classbinder-conversation-final" });
    final.createDiv({ cls: "classbinder-muted", text: c.finalTitle });
    final.createDiv({ cls: "classbinder-conversation-grade", text: sheet.final.grade });
    if (sheet.final.label) final.createDiv({ text: sheet.final.label });
    if (sheet.final.isManual) final.createDiv({ cls: "classbinder-muted", text: c.setByTeacher });
  }

  private renderCategories(page: HTMLElement, sheet: DataSheet): void {
    page.createEl("h3", { text: c.categoriesTitle });
    const grid = page.createDiv({ cls: "classbinder-conversation-categories" });
    for (const category of sheet.categories.filter((x) => x.id !== PARTICIPATION)) {
      const box = grid.createDiv({ cls: "classbinder-conversation-category" });
      const title = box.createDiv({ cls: "classbinder-conversation-category-head" });
      const left = title.createDiv();
      left.createEl("h4", { text: category.name });
      left.createDiv({ cls: "classbinder-muted", text: c.weight(category.weight) });
      title.createDiv({ cls: category.counts ? "classbinder-conversation-category-grade" : "classbinder-muted", text: category.counts ? category.mean : c.notYet });
      if (category.items.length === 0) {
        box.createEl("p", { cls: "classbinder-muted", text: c.noItems });
        continue;
      }
      const list = box.createEl("ul", { cls: "classbinder-conversation-items" });
      for (const item of category.items) {
        const li = list.createEl("li");
        li.createSpan({ cls: "classbinder-muted", text: item.kind ? `${item.date} · ${item.kind}` : item.date });
        li.createSpan({ cls: "classbinder-number", text: item.result });
      }
    }
    const open = sheet.categories.filter((x) => !x.counts && x.weight !== text.empty).map((x) => x.name);
    if (open.length > 0) page.createEl("p", { cls: "classbinder-muted", text: c.redistributed(open.join(", ")) });
  }

  private renderParticipation(page: HTMLElement, trend: readonly TrendPoint[], sheet: DataSheet): void {
    const block = page.createDiv({ cls: "classbinder-conversation-category classbinder-conversation-participation" });
    const own = sheet.categories.find((x) => x.id === PARTICIPATION);
    const title = block.createDiv({ cls: "classbinder-conversation-category-head" });
    const left = title.createDiv();
    left.createEl("h4", { text: c.participationTitle });
    const summary = sheet.participation?.summary ?? "";
    left.createDiv({ cls: "classbinder-muted", text: own ? `${c.weight(own.weight)} · ${summary}` : summary });
    title.createDiv({ cls: "classbinder-conversation-category-grade", attr: { "aria-label": c.participationGrade }, text: own?.counts ? own.mean : c.notYet });
    page = block;
    if (trend.length < 2) return;
    const decimal = (n: number) => shownDecimal(n.toFixed(2));
    const last = trend[trend.length - 1]!;
    renderLine(page.createDiv({ cls: "classbinder-conversation-chart" }), trend.map((p) => ({ date: p.date, dot: p.grade, line: p.mean, title: text.trendPoint(shortDate(p.date), p.grade, decimal(p.mean)) })), {
      summary: text.trendSummary(trend.length, decimal(last.mean), shortDate(trend[0]!.date), shortDate(last.date)),
      dotLabel: text.trendLessons,
      lineLabel: text.trendMean,
      shortDate,
    });
  }

  private renderDerivation(page: HTMLElement, sheet: DataSheet): void {
    page.createEl("h3", { text: c.derivationTitle });
    const table = page.createEl("table", { cls: "classbinder-admin-table classbinder-admin-table-narrow" });
    const body = table.createEl("tbody");
    for (const line of sheet.lines) {
      const tr = body.createEl("tr");
      tr.createEl("th", { text: line.label, attr: { scope: "row" } });
      tr.createEl("td", { cls: "classbinder-number", text: line.value });
    }
    if (sheet.note) page.createEl("p", { cls: "classbinder-muted", text: sheet.note });
    const details = page.createEl("details", { cls: "classbinder-conversation-details" });
    details.createEl("summary", { text: c.stepsTitle });
    const list = details.createEl("ol");
    for (const step of sheet.steps) list.createEl("li", { text: step });
  }

  /** Closed on every render: the student looks at this page, and the note may hold preparation. */
  private renderNote(page: HTMLElement, sheet: DataSheet): void {
    const details = page.createEl("details", { cls: "classbinder-conversation-details" });
    details.createEl("summary", { text: messages.plugin.notes.title });
    const context = this.source()?.noteContext(sheet.studentId) ?? null;
    if (context) new NoteEditor(details.createDiv({ cls: "classbinder-note-box" }), context);
    else details.createEl("p", { cls: "classbinder-muted", text: messages.plugin.notes.hidden });
  }

  private renderRemarks(page: HTMLElement, sheet: DataSheet): void {
    if (sheet.remarks.length === 0) return;
    // Closed on every render, so changing the person never shows remarks by accident.
    const details = page.createEl("details", { cls: "classbinder-conversation-details" });
    details.createEl("summary", { text: c.remarksCount(sheet.remarks.length) });
    const list = details.createEl("ul", { cls: "classbinder-conversation-remarks" });
    for (const remark of sheet.remarks) {
      const item = list.createEl("li");
      item.createSpan({ cls: "classbinder-muted", text: `${remark.date} ` });
      item.createSpan({ text: remark.note });
    }
  }

}
