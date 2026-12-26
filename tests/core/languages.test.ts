import { afterEach, describe, expect, it } from "vitest";
import { categoryLabel, inLanguage, keyLabel, languageInUse, LANGUAGES, messages, pickLanguage, shownDecimal, translations, useLanguage } from "../../src/core/index.js";

/** Every key path of a text tree, with the number of placeholders of each function. */
function shape(value: unknown, path = ""): string[] {
  if (typeof value === "function") return [`${path}(${value.length})`];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [path];
  return Object.entries(value).flatMap(([key, child]) => shape(child, `${path}.${key}`));
}

describe("core: languages", () => {
  afterEach(() => useLanguage("de"));

  it("follows Obsidian: German for de, English for any other language", () => {
    expect(pickLanguage("de")).toBe("de");
    expect(pickLanguage("de-AT")).toBe("de");
    expect(pickLanguage("en")).toBe("en");
    expect(pickLanguage("fr")).toBe("en");
    expect(pickLanguage(null)).toBe("en");
  });

  it("names the grade sheet files and the first-start text in the language of the interface", () => {
    expect(translations.en!.plugin.dataSheet.fileSingular).toBe("Grade sheet");
    expect(translations.en!.plugin.dataSheet.filePlural).toBe("Grade sheets");
    expect(translations.de!.plugin.dataSheet.fileSingular).toBe("Benotung");
    expect(translations.de!.plugin.setup.lines("X")[1]).toContain("Gewichtungen 50/20/20/10, Vornote zunächst nicht einbezogen");
    expect(translations.en!.plugin.setup.lines("X")[1]).toContain("weights 50/20/20/10, previous grade not included at first");
  });

  it("gives every translation the same keys and placeholders as German", () => {
    const german = shape(translations.de);
    for (const language of LANGUAGES) {
      const texts = translations[language];
      if (texts) expect(shape(texts), language).toEqual(german);
    }
  });

  it("keeps the text groups when switching, so captured groups stay valid", () => {
    const group = messages.plugin;
    useLanguage("en");
    expect(messages.plugin).toBe(group);
    expect(group.ribbon).toBe((translations.en ?? translations.de)!.plugin.ribbon);
  });

  it("shows decimals with the separator of the language in use", () => {
    expect(shownDecimal("2.75")).toBe("2,75");
    useLanguage("en");
    expect(shownDecimal("2.75")).toBe(`2${messages.format.decimalSeparator}75`);
  });

  it("shows the shipped category names in the language in use, own names as typed", () => {
    expect(categoryLabel("Teilleistung 1")).toBe("Teilleistung 1");
    useLanguage("en");
    expect(["Schriftliche Leistung", "Klausuren", "Mitarbeit", "Teilleistung 1", "Teilleistung 2"].map(categoryLabel)).toEqual([
      "Exams",
      "Exams",
      "Participation",
      "Partial assessment 1",
      "Partial assessment 2",
    ]);
    expect(categoryLabel("Projektarbeit")).toBe("Projektarbeit");
  });

  it("tells which language is in use", () => {
    useLanguage("en");
    expect(languageInUse()).toBe("en");
    expect(inLanguage("de", () => languageInUse())).toBe("de");
    expect(languageInUse()).toBe("en");
    useLanguage("de");
  });

  it("names the keys of the lesson view as the Mac or the PC shows them", () => {
    expect(messages.plugin.lessonHelp(true)).toContain("⌫ löscht");
    expect(messages.plugin.lessonHelp(true)).toContain("Cmd+Z");
    expect(messages.plugin.lessonHelp(false)).toContain("Entf löscht");
    expect(messages.plugin.lessonHelp(false)).toContain("Strg+Z");
  });

  it("shows the shipped grading key names in the language in use, own names as typed", () => {
    useLanguage("en");
    expect(keyLabel("Anlage B/C und AV")).toBe("Anlage B/C and AV");
    expect(keyLabel("Anlage D (Q1/Q2)")).toBe("Anlage D (Q1/Q2)");
    expect(keyLabel("IHK")).toBe("IHK");
    // 1.5 dropped the suffix; an unchanged name from an earlier store follows, in either language
    expect(keyLabel("Anlage D (Q1/Q2) (Punkte)")).toBe("Anlage D (Q1/Q2)");
    expect(keyLabel("IHK (percent)")).toBe("IHK");
    expect(keyLabel("Anlage A")).toBe("Anlage A");
    expect(keyLabel("Mein Schlüssel")).toBe("Mein Schlüssel");
    useLanguage("de");
    expect(keyLabel("Anlage B/C and AV")).toBe("Anlage B/C und AV");
  });
});
