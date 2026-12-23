import { setTooltip } from "obsidian";

/** A labelled drop-down as the toolbars show it; the label is read by screen readers only. */
export function selectField(parent: HTMLElement, label: string, options: [string, string][], value: string, onChange: (value: string) => void, long?: (key: string) => string): void {
  const wrap = parent.createEl("label", { cls: "classbinder-select" });
  wrap.createSpan({ cls: "classbinder-sr-only", text: label });
  const el = wrap.createEl("select", { cls: "dropdown" });
  for (const [key, name] of options) el.createEl("option", { value: key, text: name, attr: long ? { title: long(key) } : {} });
  el.value = value;
  if (long) setTooltip(el, `${label}: ${long(value)}`);
  el.addEventListener("change", () => onChange(el.value));
}
