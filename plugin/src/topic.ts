/**
 * The addition ("Zusatz") of a single assessment, e.g. "Präsentation" for Teilleistung 1.
 * It is the free field `kind` of the entries: the class test or exam the plugin writes there itself is a kind, not an
 * addition, and is not lifted to the name. Only an addition that reads exactly like such a word ("Klausur") gets its own
 * field `addition`, so it can be told from the automatic word.
 */
import { translations, type Entry } from "../../src/core/index.js";

/** Long enough for "Präsentation zum Projektmanagement", short enough for a column and the PDF. */
export const TOPIC_MAX = 40;

const AUTO_KINDS = new Set(Object.values(translations).flatMap((t) => (t ? [t.plugin.classTest, t.plugin.exam] : [])));

/** The written kinds the plugin sets by itself (class test, exam) in any language. */
export const isAutoKind = (kind: string) => AUTO_KINDS.has(kind);

/** Invisible and control characters (zero-width, direction marks, line breaks) that must not end up in a name. */
const INVISIBLE = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;
const withoutInvisible = (value: string) => value.replace(INVISIBLE, "");

/** The addition worth showing, or null: empty and automatic kinds are none. */
export const topicOfKind = (kind: string | undefined): string | null => (kind && !isAutoKind(kind) ? kind : null);

/**
 * The addition of one entry: the field `addition` where there is one, otherwise the kind unless it is an automatic word.
 * Invisible characters (an earlier test build marked typed words with one) are dropped when reading; a kind that had one
 * counts as typed.
 */
export function topicOfEntry(entry: { kind?: string | undefined; addition?: string | undefined } | null | undefined): string | null {
  if (!entry) return null;
  const added = cleanTopic(entry.addition ?? "");
  if (added) return added;
  const kind = entry.kind ?? "";
  const clean = cleanTopic(kind);
  return clean && clean !== kind ? clean : topicOfKind(clean || undefined);
}

/**
 * What to store for an addition: `kind` carries it, as before. Only when it reads like an automatic word it goes to
 * `addition`, and the automatic word stays in `kind`, so neither overwrites the other. Empty keeps the automatic word.
 */
export function fieldsOfTopic(topic: string, autoKind: string): { kind?: string; addition?: string } {
  const typed = cleanTopic(topic);
  const auto = cleanTopic(autoKind);
  if (typed === "") return auto ? { kind: auto } : {};
  if (!isAutoKind(typed)) return { kind: typed };
  return { ...(auto ? { kind: auto } : {}), addition: typed };
}

/** "Teilleistung 1 (Präsentation)"; without an addition just the name. */
export const withTopic = (name: string, topic: string | null) => (topic ? `${name} (${topic})` : name);

/**
 * The addition that belongs to the whole category: the one assessment held so far has one.
 * With several assessments each keeps its own addition at the assessment.
 */
export function categoryTopic(entries: readonly Entry[]): string | null {
  const occasions = new Set(entries.map((e) => e.date ?? e.id));
  if (occasions.size !== 1) return null;
  return topicOfEntry(entries[0]);
}

/** Trimmed and with single spaces; "" means none. */
export const cleanTopic = (value: string) => withoutInvisible(value).trim().replace(/\s+/g, " ");
