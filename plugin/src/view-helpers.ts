import { messages } from "../../src/core/index.js";
import type { Mark } from "./grade-book.js";

const text = messages.plugin;

export const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar day as ISO date; the clock is only read here, never in the core. */
export const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
export const asDate = (iso: string) => new Date(`${iso}T12:00:00`);
export const shownDate = (iso: string) =>
  asDate(iso).toLocaleDateString(messages.format.locale, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const shortDate = (iso: string) => asDate(iso).toLocaleDateString(messages.format.locale, { day: "2-digit", month: "2-digit" });
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
export const markText = (mark: Mark) => (typeof mark === "number" ? text.gradeButton(mark) : mark === "excused" ? text.excused : text.notGraded);
export const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
