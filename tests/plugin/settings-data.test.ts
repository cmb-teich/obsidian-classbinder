import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, migrateSettings } from "../../plugin/src/settings-data.js";

describe("plugin: stored settings", () => {
  it("takes over the former template folder, so an existing setup keeps its look", () => {
    const settings = migrateSettings({ kanteFolder: "/Vorlagen/haus", teacherName: "A. Beispiel" });
    expect(settings.templateFolder).toBe("/Vorlagen/haus");
    expect(settings.teacherName).toBe("A. Beispiel");
    expect("kanteFolder" in settings).toBe(false);
  });

  it("keeps a template folder emptied later and fills keys added later", () => {
    const settings = migrateSettings({ kanteFolder: "/alt", templateFolder: "", sheetContents: { remarks: true } });
    expect(settings.templateFolder).toBe("");
    expect(settings.sheetContents).toEqual({ ...DEFAULT_SETTINGS.sheetContents, remarks: true });
    expect(settings.sheetSignature).toBe(true);
  });

  it("starts with the standard PDF and no template", () => {
    expect(migrateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.templateFolder).toBe("");
  });

  it("writes the grade sheet in the interface language until it is set", () => {
    expect(migrateSettings(null, "en").sheetLanguage).toBe("en");
    expect(migrateSettings({ sheetLanguage: "de" }, "en").sheetLanguage).toBe("de");
  });
});
