/**
 * The addition ("Zusatz") of a single assessment, e.g. "Präsentation" for Teilleistung 1.
 * It is the existing free field `kind` of the entries, so there are never two competing descriptions:
 * the class test or exam the plugin writes there itself is a kind, not an addition, and is not lifted to the name.
 */
import { translations, type Entry } from "../../src/core/index.js";

/** Long enough for "Präsentation zum Projektmanagement", short enough for a column and the PDF. */
export const TOPIC_MAX = 40;

const AUTO_KINDS = new Set(Object.values(translations).flatMap((t) => (t ? [t.plugin.classTest, t.plugin.exam] : [])));

/** The written kinds the plugin sets by itself (class test, exam) in any language. */
export const isAutoKind = (kind: string) => AUTO_KINDS.has(kind);

/** The addition worth showing, or null: empty and automatic kinds are none. */
export const topicOfKind = (kind: string | undefined): string | null => (kind && !isAutoKind(kind) ? kind : null);

/** "Teilleistung 1 (Präsentation)"; without an addition just the name. */
export const withTopic = (name: string, topic: string | null) => (topic ? `${name} (${topic})` : name);

/**
 * The addition that belongs to the whole category: the one assessment held so far has one.
 * With several assessments each keeps its own addition at the assessment.
 */
export function categoryTopic(entries: readonly Entry[]): string | null {
  const occasions = new Set(entries.map((e) => e.date ?? e.id));
  if (occasions.size !== 1) return null;
  return topicOfKind(entries[0]?.kind);
}

/** Trimmed and with single spaces; "" means none. */
export const cleanTopic = (value: string) => value.trim().replace(/\s+/g, " ");
