import { describe, expect, it } from "vitest";
import { toSettingsPath } from "../../plugin/src/file-access.js";

const vault = "/Users/test/Vault";

describe("a place chosen in the system dialog", () => {
  it("inside the vault becomes a vault path", () => {
    expect(toSettingsPath(`${vault}/Classbinder/Daten`, { where: "vault", keepInsideAsVaultPath: true }, vault)).toBe("Classbinder/Daten");
  });
  it("outside the vault is refused where only the vault is allowed", () => {
    expect(toSettingsPath("/Users/test/Other", { where: "vault", keepInsideAsVaultPath: true }, vault)).toBeNull();
  });
  it("outside the vault stays a full path where that is allowed", () => {
    expect(toSettingsPath("/Users/test/Other", { where: "anywhere", keepInsideAsVaultPath: true }, vault)).toBe("/Users/test/Other");
  });
  it("stays a full path for programs and templates even inside the vault", () => {
    expect(toSettingsPath(`${vault}/Vorlage`, { where: "anywhere", keepInsideAsVaultPath: false }, vault)).toBe(`${vault}/Vorlage`);
  });
});
