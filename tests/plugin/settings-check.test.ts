import { describe, expect, it } from "vitest";
import { keyFileStatus, storeFolderStatus } from "../../plugin/src/settings-check.js";

describe("plugin: checking the paths in the settings", () => {
  it("names a missing store folder and one without courses.json", () => {
    expect(storeFolderStatus({ isFolder: false, hasCourses: false })).toEqual({ isProblem: true, text: "Diesen Ordner gibt es im Vault noch nicht. Die Ansicht „Noten“ bietet an, hier eine neue Datenablage anzulegen." });
    expect(storeFolderStatus({ isFolder: true, hasCourses: false }).text).toMatch(/courses\.json/);
    expect(storeFolderStatus({ isFolder: true, hasCourses: true })).toEqual({ isProblem: false, text: "Datenablage gefunden." });
  });

  it("says how many IDs of the store have a name in the key file, and warns when none or few do", () => {
    const people = new Map([["AB12", {}], ["CD34", {}]]);
    expect(keyFileStatus(null, ["AB12"])).toEqual({ isProblem: true, text: "Diese Datei gibt es nicht. Es stehen dann nur Kürzel da." });
    expect(keyFileStatus(people, ["AB12", "CD34"])).toEqual({ isProblem: false, text: "Alle 2 Kürzel der Datenablage haben hier einen Namen." });
    expect(keyFileStatus(people, ["AB12", "EF56", "GH78"])).toEqual({ isProblem: true, text: "Nur 1 von 3 Kürzeln der Datenablage hat hier einen Namen. Passt die Datei zu dieser Datenablage?" });
    expect(keyFileStatus(people, ["XY99"]).text).toMatch(/Kein Kürzel/);
    expect(keyFileStatus(people, [])).toEqual({ isProblem: false, text: "2 Namen gefunden." });
  });
});
