import type { GradesView } from "./view.js";
import type { Table } from "./table-model.js";
import { buildStatistics } from "./statistics.js";
import { decimal, renderDistribution, renderLine, renderScale } from "./charts.js";
import { printButton, viewSwitch } from "./view-widgets.js";
import { shortDate } from "./view-helpers.js";
import { text } from "./view-shared.js";
import { topicOfEntry, withTopic } from "./topic.js";

export function renderStats(view: GradesView, root: HTMLElement, table: Table): void {
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  bar.createEl("h3", { cls: "classbinder-mode-title", text: `${view.courseName()} · ${text.statsTitle}` });
  const actions = bar.createDiv({ cls: "classbinder-actions" });
  viewSwitch(view, actions, "stats");
  printButton(view, actions, "stats");

  const stats = buildStatistics(table, view.lessonCategory()?.id);
  const page = root.createDiv({ cls: "classbinder-stats" });
  if (stats.finals.every((n) => n === 0) && stats.assessments.length === 0 && stats.participation.length === 0) {
    page.createEl("p", { cls: "classbinder-muted", text: text.noStats });
    return;
  }
  const grid = page.createDiv({ cls: "classbinder-stats-grid" });
  const finalGrades = table.rows.map((r) => r.final.grade).filter((g): g is number => g !== null);
  const meanOf = (values: number[]) => (values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length);
  const card = (title: string) => {
    const section = grid.createEl("section", { cls: "classbinder-stats-card" });
    section.createEl("h4", { text: title });
    return section;
  };
  renderDistribution(card(text.finalsTitle), stats.finals, { mean: meanOf(finalGrades), scale: table.scale });
  renderScale(card(text.categoriesTitle), stats.categories.map((c) => ({ label: c.name, value: c.mean })), undefined, table.scale, table.basis === "percent");
  if (stats.participation.length > 0) {
    const first = stats.participation[0]!;
    const last = stats.participation[stats.participation.length - 1]!;
    renderLine(card(text.participationTitle), stats.participation.map((p) => ({
      date: p.date, line: p.mean, title: text.participationPoint(shortDate(p.date), decimal(p.mean), p.count),
    })), {
      summary: text.participationSummary(stats.participation.length, decimal(first.mean), decimal(last.mean), shortDate(first.date), shortDate(last.date)),
      lineLabel: text.participationLine,
      shortDate,
      table: {
        head: [text.dateColumn, text.meanColumn, text.countColumn],
        rows: stats.participation.map((p) => [shortDate(p.date), decimal(p.mean), String(p.count)]),
      },
    });
  }
  if (stats.assessments.length > 0) {
    page.createEl("h4", { cls: "classbinder-stats-heading", text: text.assessmentsTitle });
    const small = page.createDiv({ cls: "classbinder-stats-grid is-small" });
    for (const a of stats.assessments) {
      const section = small.createEl("section", { cls: "classbinder-stats-card" });
      const total = a.counts.reduce((x, y) => x + y, 0);
      // An addition names the category: "Teilleistung 1 (Präsentation)"; a class test or exam stands for itself.
      const topic = topicOfEntry(a);
      const title = topic ? withTopic(a.categoryName, topic) : a.categoryName;
      section.createEl("h5", { text: text.assessmentLabel(title, a.date ? shortDate(a.date) : "", topic ? undefined : a.kind) });
      section.createDiv({ cls: "classbinder-muted classbinder-stats-sub", text: [a.kind && !topic ? a.categoryName : "", text.assessmentMean(decimal(a.mean), total)].filter(Boolean).join(" · ") });
      renderDistribution(section, a.counts, { mean: a.mean, compact: true, scale: table.scale });
    }
  }
}
