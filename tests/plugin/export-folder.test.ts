import { describe, expect, it } from "vitest";
import { absoluteFolder, exportFolderFor, folderProblem, isOutsideVault } from "../../plugin/src/export-folder.js";

describe("plugin: folder for the Benotung PDFs", () => {
  it("lies in the vault by default, with a folder per school year and class", () => {
    expect(exportFolderFor("", "2026/27-1", "AX23")).toBe("Classbinder/Ausdrucke/2026-27/AX23");
    expect(exportFolderFor("Benotungen", "2026/27-1", "AX23")).toBe("Benotungen/2026-27/AX23");
    expect(exportFolderFor("Unterricht/Noten/", "2026/27-2", "BY25")).toBe("Unterricht/Noten/2026-27/BY25");
  });

  it("can also lie outside the vault, given as a full path or from the home folder", () => {
    expect(isOutsideVault("/Users/x/Benotungen")).toBe(true);
    expect(isOutsideVault("~/Documents/Benotungen")).toBe(true);
    expect(isOutsideVault("Benotungen")).toBe(false);
    expect(exportFolderFor("~/Documents/Benotungen", "2026/27-1", "AX23")).toBe("~/Documents/Benotungen/2026-27/AX23");
  });

  it("turns a vault path or ~ into a full path", () => {
    expect(absoluteFolder("Benotungen/2026-27/AX23", "/Vault", "/Users/x")).toBe("/Vault/Benotungen/2026-27/AX23");
    expect(absoluteFolder("~/Documents/B", "/Vault", "/Users/x")).toBe("/Users/x/Documents/B");
    expect(absoluteFolder("/abs/B", "/Vault", "/Users/x")).toBe("/abs/B");
  });

  it("refuses paths that climb out with ..", () => {
    expect(folderProblem("../Benotungen")).not.toBeNull();
    expect(folderProblem("Benotungen/../../x")).not.toBeNull();
    expect(folderProblem("Benotungen")).toBeNull();
    expect(folderProblem("")).toBeNull();
  });
});
