import { describe, expect, it } from "vitest";
import { displayName, formatKeyFile, parseKeyFile, parseKeyFileEmails, parseKeyFilePeople, sortName, splitName } from "../../plugin/src/key-file.js";

describe("plugin: key file", () => {
  it("reads ID and name per line, with BOM, Windows line ends and blank lines (old two-column file)", () => {
    const names = parseKeyFile("\uFEFFstudentId;name\r\nKX482;Testperson 01\r\n\r\nAB123;Testperson 02\n");
    expect(names).toEqual(new Map([["KX482", "Testperson 01"], ["AB123", "Testperson 02"]]));
  });

  it("skips lines without a valid ID or name", () => {
    expect(parseKeyFile("studentId;name\nMustermann;Max\nKX482;\nAB123;Testperson 02")).toEqual(new Map([["AB123", "Testperson 02"]]));
  });

  it("keeps last and first name apart and writes them back unchanged", () => {
    const file = "studentId;lastName;firstName;email\nAB12;Beispiel;Anna Lena;anna@example.org\nCD34;van Muster;Ben;\n";
    const people = parseKeyFilePeople(file);
    expect(people.get("AB12")).toEqual({ lastName: "Beispiel", firstName: "Anna Lena", email: "anna@example.org" });
    expect(people.get("CD34")).toEqual({ lastName: "van Muster", firstName: "Ben" });
    expect(formatKeyFile(people)).toBe(file);
    expect(parseKeyFile(file).get("CD34")).toBe("Ben van Muster");
    expect(parseKeyFileEmails(file)).toEqual(new Map([["AB12", "anna@example.org"]]));
  });

  it("splits an old full name at the last word, and reads the e-mail of the three-column file", () => {
    const people = parseKeyFilePeople("studentId;name;email\nAB12;Anna Lena Beispiel;anna@example.org\nCD34;Cem;\n");
    expect(people.get("AB12")).toEqual({ firstName: "Anna Lena", lastName: "Beispiel", email: "anna@example.org" });
    expect(people.get("CD34")).toEqual({ firstName: "", lastName: "Cem" });
  });

  it("takes 'Nachname, Vorname' as typed, otherwise the last word as last name", () => {
    expect(splitName("Muster, Ben Karl")).toEqual({ lastName: "Muster", firstName: "Ben Karl" });
    expect(splitName("  Ben   Karl Muster ")).toEqual({ lastName: "Muster", firstName: "Ben Karl" });
  });

  it("shows 'Vorname Nachname' and sorts by last name", () => {
    const anna = { firstName: "Anna", lastName: "Zander" };
    const ben = { firstName: "Ben", lastName: "Adler" };
    expect(displayName(anna)).toBe("Anna Zander");
    expect([anna, ben].sort((a, b) => sortName(a).localeCompare(sortName(b), "de")).map(displayName)).toEqual(["Ben Adler", "Anna Zander"]);
  });
});
