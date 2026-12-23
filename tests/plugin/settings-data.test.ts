import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, defaultFolders, migrateSettings, settingsNeedSaving } from "../../plugin/src/settings-data.js";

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

  it("puts a new setup into Classbinder/Daten and Classbinder/Ausdrucke, in English Data and Printouts", () => {
    expect(defaultFolders("de")).toEqual({ store: "Classbinder/Daten", export: "Classbinder/Ausdrucke", notes: "Classbinder/Notizen" });
    expect(defaultFolders("en")).toEqual({ store: "Classbinder/Data", export: "Classbinder/Printouts", notes: "Classbinder/Notes" });
    expect(migrateSettings(null, "de")).toMatchObject({ storeFolder: "Classbinder/Daten", exportFolder: "Classbinder/Ausdrucke" });
    expect(migrateSettings(null, "en")).toMatchObject({ storeFolder: "Classbinder/Data", exportFolder: "Classbinder/Printouts" });
  });

  it("keeps a setup of version 1.0.0: data directly in Classbinder, PDFs in Benotungen", () => {
    const saved = migrateSettings({ storeFolder: "Classbinder", exportFolder: "", teacherName: "A. Beispiel" }, "de");
    expect(saved).toMatchObject({ storeFolder: "Classbinder", exportFolder: "Benotungen", teacherName: "A. Beispiel" });
    // Never configured, but a data store of 1.0.0 lies in the old default folder.
    expect(migrateSettings(null, "de", true)).toMatchObject({ storeFolder: "Classbinder", exportFolder: "Benotungen" });
    // Settings without the folder keys come from 1.0.0 as well.
    expect(migrateSettings({ teacherName: "A. Beispiel" }, "en")).toMatchObject({ storeFolder: "Classbinder", exportFolder: "Benotungen" });
  });

  it("gives every setup a notes folder, also one saved by an earlier version", () => {
    expect(migrateSettings({ storeFolder: "Classbinder/Daten", exportFolder: "Classbinder/Ausdrucke" }, "de").notesFolder).toBe("Classbinder/Notizen");
    expect(migrateSettings({ storeFolder: "Classbinder/Data", exportFolder: "x" }, "en").notesFolder).toBe("Classbinder/Notes");
    expect(migrateSettings({ notesFolder: "Schule/Notizen" }, "en").notesFolder).toBe("Schule/Notizen");
    expect(migrateSettings({ notesFolder: "" }, "de").notesFolder).toBe("Classbinder/Notizen");
  });

  it("leaves folders the user chose alone, whatever the language", () => {
    const own = migrateSettings({ storeFolder: "Schule/Noten", exportFolder: "~/Documents/PDF" }, "en");
    expect(own).toMatchObject({ storeFolder: "Schule/Noten", exportFolder: "~/Documents/PDF" });
  });

  it("asks to save the folders once, so a later change of language moves nothing", () => {
    expect(settingsNeedSaving(null)).toBe(true);
    expect(settingsNeedSaving({ storeFolder: "Classbinder", exportFolder: "" })).toBe(true);
    expect(settingsNeedSaving({ teacherName: "x" })).toBe(true);
    expect(settingsNeedSaving({ storeFolder: "Classbinder/Daten", exportFolder: "Classbinder/Ausdrucke", notesFolder: "Classbinder/Notizen" })).toBe(false);
    expect(settingsNeedSaving({ storeFolder: "Classbinder/Daten", exportFolder: "Classbinder/Ausdrucke" })).toBe(true);
  });
});
