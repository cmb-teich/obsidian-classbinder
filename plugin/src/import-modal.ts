import { Modal, Setting, type App, type ButtonComponent } from "obsidian";
import { messages } from "../../src/core/index.js";
import { decodeCsv, parseUntisCsv, planImport, type ClassPeople, type ImportPlan } from "./untis-import.js";

const text = messages.plugin;
const admin = messages.plugin.admin;

/**
 * Untis class list: choose the file, see what would change, then apply. Nothing is written before "Übernehmen";
 * the file itself is read only in memory and never copied.
 */
export class ImportModal extends Modal {
  private plan: ImportPlan | null = null;
  private preview!: HTMLElement;
  private apply!: ButtonComponent;

  constructor(
    app: App,
    private readonly className: string,
    private readonly people: ClassPeople,
    private readonly shownDate: (iso: string) => string,
    private readonly onApply: (plan: ImportPlan) => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(admin.importTitle(this.className));
    contentEl.addClass("classbinder-modal");
    const input = createEl("input", { attr: { type: "file", accept: ".csv,.txt,text/csv,text/plain", "aria-label": admin.importFileLabel } });
    input.addClass("classbinder-sr-only");
    new Setting(contentEl)
      .setName(admin.importFileLabel)
      .setDesc(admin.importFileDescription)
      .addButton((b) => b.setButtonText(admin.importChooseFile).onClick(() => input.click()));
    contentEl.appendChild(input);
    input.addEventListener("change", () => void this.read(input.files?.[0]));
    this.preview = contentEl.createDiv({ cls: "classbinder-import-preview", attr: { "aria-live": "polite" } });
    this.preview.createEl("p", { cls: "classbinder-muted", text: admin.importNoFile });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => {
        this.apply = b;
        b.setButtonText(admin.importApply(0)).setCta().setDisabled(true).onClick(async () => {
          if (!this.plan) return;
          b.setDisabled(true);
          await this.onApply(this.plan);
          this.close();
        });
      });
  }

  private async read(file: File | undefined): Promise<void> {
    if (!file) return;
    const { rows, problems } = parseUntisCsv(decodeCsv(await file.arrayBuffer()));
    this.plan = planImport(rows, this.people, this.className);
    this.render(this.plan, problems, file.name);
  }

  private render(plan: ImportPlan, problems: readonly string[], fileName: string): void {
    const p = this.preview;
    p.empty();
    p.createEl("p", { cls: "classbinder-muted", text: admin.importChosen(fileName) });
    const emailChanges = plan.known.filter((k) => k.isEmailChange);
    const changes = plan.added.length + emailChanges.length + plan.leaving.length;
    const list = (title: string, lines: readonly string[]) => {
      if (lines.length === 0) return;
      p.createEl("h3", { text: title });
      const ul = p.createEl("ul");
      for (const line of lines) ul.createEl("li", { text: line });
    };
    const dated = (name: string, from: string | null, extra: string) =>
      [name, from ? admin.importFrom(this.shownDate(from)) : "", extra].filter((x) => x !== "").join(" · ");
    list(admin.importAdded(plan.added.length), plan.added.map((a) => dated(a.name, a.from, a.email ? "" : admin.importNoEmail)));
    list(admin.importLeaving(plan.leaving.length), plan.leaving.map((l) => `${l.name} · ${admin.importTo(this.shownDate(l.to))}`));
    // Who leaves shows once, under "Ausgetreten".
    const leaving = new Set(plan.leaving.map((l) => l.studentId));
    const staying = plan.known.filter((k) => !leaving.has(k.studentId));
    list(admin.importKnown(staying.length), staying.map((k) => (k.isEmailChange ? `${k.name} · ${admin.importEmailNew}` : k.name)));
    list(admin.importOtherClass(plan.otherClass.length, this.className), plan.otherClass.map((r) => `${r.firstName} ${r.lastName} · ${r.className}`));
    list(admin.importProblems(problems.length), problems);
    if (changes === 0 && problems.length === 0) p.createEl("p", { text: admin.importNothing });
    this.apply.setButtonText(admin.importApply(changes)).setDisabled(changes === 0);
  }

  onClose(): void {
    this.plan = null;
    this.contentEl.empty();
  }
}
