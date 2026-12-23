import { describe, expect, it } from "vitest";
import type { Entry } from "../../src/core/index.js";
import { categoryTopic, cleanTopic, isAutoKind, topicOfKind, withTopic } from "../../plugin/src/topic.js";

const entry = (date: string, kind?: string): Entry =>
  ({ id: `e${date}`, studentId: "AB123", courseId: "AX23-D", categoryId: "assessment1", scale: "grade", value: 2, date, ...(kind ? { kind } : {}) }) as Entry;

describe("plugin: addition of an assessment", () => {
  it("names the category with the addition of its only assessment", () => {
    expect(categoryTopic([entry("2026-11-23", "Präsentation"), entry("2026-11-23", "Präsentation")])).toBe("Präsentation");
    expect(withTopic("Teilleistung 1", "Präsentation")).toBe("Teilleistung 1 (Präsentation)");
  });

  it("keeps the additions at the assessments when there are several, and none without one", () => {
    expect(categoryTopic([entry("2026-11-23", "Präsentation"), entry("2026-12-07", "Projekt")])).toBeNull();
    expect(categoryTopic([entry("2026-11-23")])).toBeNull();
    expect(withTopic("Teilleistung 1", null)).toBe("Teilleistung 1");
  });

  it("does not treat the class test or exam the plugin writes itself as an addition", () => {
    expect(isAutoKind("Klassenarbeit")).toBe(true);
    expect(isAutoKind("Exam")).toBe(true);
    expect(topicOfKind("Klausur")).toBeNull();
    expect(topicOfKind("Klassenarbeit Datenbanken")).toBe("Klassenarbeit Datenbanken");
  });

  it("cleans what was typed", () => {
    expect(cleanTopic("  Präsentation   Gruppe  ")).toBe("Präsentation Gruppe");
  });
});
