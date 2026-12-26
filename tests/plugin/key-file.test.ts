import { readFileSync } from "node:fs";
import { viewSource } from "../support/view-source.js";
import { describe, expect, it } from "vitest";
import { NICKNAME_MAX, cleanNickname, displayName, formatKeyFile, shownName, parseKeyFilePeople, sortName, splitName } from "../../plugin/src/key-file.js";

/** The names as shown, "Vorname Nachname", by ID. */
const parseKeyFile = (content: string) => new Map([...parseKeyFilePeople(content)].map(([id, p]) => [id, displayName(p)]));
/** The e-mail addresses by ID; empty ones are left out. */
const parseKeyFileEmails = (content: string) => new Map([...parseKeyFilePeople(content)].flatMap(([id, p]) => (p.email ? [[id, p.email] as const] : [])));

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

  describe("nickname (optional)", () => {
    const withNick = "studentId;lastName;firstName;email;nickname\nAB12;Beispiel;Alexander;;Alex\nCD34;Muster;Ben;;\n";

    it("reads it from a fifth column and writes it back byte by byte", () => {
      const people = parseKeyFilePeople(withNick);
      expect(people.get("AB12")).toEqual({ lastName: "Beispiel", firstName: "Alexander", nickname: "Alex" });
      expect(people.get("CD34")).toEqual({ lastName: "Muster", firstName: "Ben" });
      expect(formatKeyFile(people)).toBe(withNick);
    });

    it("leaves files without nicknames exactly as they were: same four columns, same bytes", () => {
      const file = "studentId;lastName;firstName;email\nAB12;Beispiel;Anna;a@example.org\n";
      expect(formatKeyFile(parseKeyFilePeople(file))).toBe(file);
    });

    it("writes the fifth column only when somebody has a nickname, and never an empty one", () => {
      const none = new Map([["AB12", { lastName: "A", firstName: "B", nickname: "  " }]]);
      expect(formatKeyFile(none)).toBe("studentId;lastName;firstName;email\nAB12;A;B;\n");
      expect(parseKeyFilePeople(formatKeyFile(none)).get("AB12")).toEqual({ lastName: "A", firstName: "B" });
    });

    it("trims, drops line breaks and semicolons and limits the length", () => {
      expect(cleanNickname("  Alex \n Bee;  ")).toBe("Alex Bee");
      expect(cleanNickname("x".repeat(NICKNAME_MAX + 20))).toHaveLength(NICKNAME_MAX);
    });

    it("shows 'Alexander Beispiel (Alex)' only through shownName; displayName and sorting stay official", () => {
      const person = { firstName: "Alexander", lastName: "Beispiel", nickname: "Alex" };
      expect(shownName(person)).toBe("Alexander Beispiel (Alex)");
      expect(shownName({ firstName: "Ben", lastName: "Muster" })).toBe("Ben Muster");
      expect(displayName(person)).toBe("Alexander Beispiel");
      expect(sortName(person)).toBe("Beispiel Alexander");
    });

    it("keeps the nickname when the old name-only reader maps are built from it", () => {
      expect(parseKeyFile(withNick).get("AB12")).toBe("Alexander Beispiel");
    });
  });
});

describe("plugin: nickname wiring", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("is edited in the person form and cleaned before it is saved", () => {
    const admin = read("plugin/src/admin-classes.ts");
    expect(admin).toContain('key: "nickname"');
    expect(admin).toContain('cleanNickname(v.nickname ?? "")');
  });
  it("is shown on screen through shownName only, while exports keep the official names", () => {
    const view = viewSource();
    expect(view).toContain("[id, shownName(p)]");
    expect(view).toContain("names: view.officialNames");
    expect(read("plugin/src/view-export.ts")).toContain('what !== "sheets"');
  });
  it("is never written outside the key file", () => {
    for (const file of ["plugin/src/data-sheet.ts", "plugin/src/notes-service.ts", "plugin/src/store.ts"]) {
      expect(read(file)).not.toMatch(/nickname/i);
    }
  });
});
