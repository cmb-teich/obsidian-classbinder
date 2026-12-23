import { describe, expect, it } from "vitest";
import { applyImport, decodeCsv, parseUntisCsv, planImport } from "../../plugin/src/untis-import.js";
import type { Person } from "../../plugin/src/key-file.js";

// Made-up people only; the layout follows the Untis report "Schüler*innen im Unterricht".
const HEADER = ["Langname", "Vorname", "Klasse", "Geschlecht", "Eintrittsdatum", "Austrittsdatum", "E-Mail Adresse", "Mobiltelefon", "Telefonnummer"];
const people = [
  ["Beispiel", "Anna", "AX23", "w", "01.08.2026", "", "anna.beispiel@example.org", "0170 000000", "0000 000"],
  ["Muster", "Ben Karl", "AX23", "", "03.12.2026", "", "", "", ""],
  ["Größe", "Cem", "AX23", "", "01.08.2026", "15.11.2026", "cem.groesse@example.org", "", ""],
];
const csv = (separator: string, rows = people, eol = "\n") => [HEADER, ...rows].map((r) => r.join(separator)).join(eol) + eol + eol;

describe("plugin: reading the Untis class list", () => {
  it("reads the tab-separated report by column names, with dates as ISO and an empty line at the end", () => {
    const { rows, problems } = parseUntisCsv(csv("\t"));
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { line: 2, lastName: "Beispiel", firstName: "Anna", className: "AX23", from: "2026-08-01", to: null, email: "anna.beispiel@example.org" },
      { line: 3, lastName: "Muster", firstName: "Ben Karl", className: "AX23", from: "2026-12-03", to: null, email: null },
      { line: 4, lastName: "Größe", firstName: "Cem", className: "AX23", from: "2026-08-01", to: "2026-11-15", email: "cem.groesse@example.org" },
    ]);
  });

  it("never keeps gender or phone numbers", () => {
    const text = JSON.stringify(parseUntisCsv(csv("\t")));
    expect(text).not.toMatch(/0170|0000 000|"w"/);
  });

  it("also reads semicolons, commas with quotes, CRLF and a byte order mark", () => {
    expect(parseUntisCsv("\uFEFF" + csv(";", people, "\r\n")).rows).toHaveLength(3);
    const quoted = [HEADER.join(","), `"Muster","Ben, Karl",AX23,,03.12.2026,,,,`].join("\n");
    expect(parseUntisCsv(quoted).rows[0]).toMatchObject({ firstName: "Ben, Karl", lastName: "Muster" });
  });

  it("finds the columns by name in any order", () => {
    const order = [4, 1, 0, 6, 2, 3, 5, 7, 8];
    const shuffled = [order.map((i) => HEADER[i]), ...people.map((p) => order.map((i) => p[i]))].map((r) => r.join("\t")).join("\n");
    expect(parseUntisCsv(shuffled).rows.map((r) => r.firstName)).toEqual(["Anna", "Ben Karl", "Cem"]);
  });

  it("names missing columns and bad lines instead of guessing", () => {
    expect(parseUntisCsv("Name\tKlasse\nX\tAX23\n").problems[0]).toMatch(/Langname|Vorname/);
    const bad = parseUntisCsv(csv("\t", [["", "Anna", "AX23", "", "1.8.26", "", "keine-adresse", "", ""]]));
    expect(bad.rows).toEqual([]);
    expect(bad.problems.join(" ")).toMatch(/Zeile 2/);
  });

  it("drops an e-mail address that is not one, but keeps the person", () => {
    const { rows, problems } = parseUntisCsv(csv("\t", [["Beispiel", "Anna", "AX23", "", "01.08.2026", "", "anna(at)example", "", ""]]));
    expect(rows[0]).toMatchObject({ firstName: "Anna", email: null });
    expect(problems.join(" ")).toMatch(/E-Mail/);
  });

  it("decodes UTF-8 and falls back to Windows-1252 for umlauts", () => {
    expect(decodeCsv(new TextEncoder().encode("Größe").buffer)).toBe("Größe");
    expect(decodeCsv(new Uint8Array([0x47, 0x72, 0xf6, 0xdf, 0x65]).buffer)).toBe("Größe");
  });
});

describe("plugin: importing the class list", () => {
  const rows = parseUntisCsv(csv("\t")).rows;
  const existing = {
    members: [{ studentId: "AB12", from: "2026-08-01" }, { studentId: "CD34", from: "2026-08-01" }],
    people: new Map<string, Person>([["AB12", { firstName: "Anna", lastName: "Beispiel" }], ["CD34", { firstName: "Cem", lastName: "Größe" }]]),
  };

  it("sorts the lines into new, known, left and other classes before anything is written", () => {
    const plan = planImport(rows, existing, "AX23");
    expect(plan.added.map((p) => p.name)).toEqual(["Ben Karl Muster"]);
    expect(plan.known.map((p) => [p.studentId, p.email])).toEqual([["AB12", "anna.beispiel@example.org"], ["CD34", "cem.groesse@example.org"]]);
    expect(plan.leaving.map((p) => [p.studentId, p.to])).toEqual([["CD34", "2026-11-15"]]);
    expect(planImport(rows, existing, "CZ24").otherClass).toHaveLength(3);
  });

  it("adds new students with their entry date, fills in e-mails and ends the membership of who has left", () => {
    const plan = planImport(rows, existing, "AX23");
    const ids = ["EF56"];
    const result = applyImport(plan, existing, { members: existing.members, register: [] }, ids);
    expect(result.members).toEqual([
      { studentId: "AB12", from: "2026-08-01" },
      { studentId: "CD34", from: "2026-08-01", to: "2026-11-15" },
      { studentId: "EF56", from: "2026-12-03" },
    ]);
    expect(result.register).toEqual([{ studentId: "EF56", issuedOn: "2026-12-03" }]);
    expect(result.people.get("EF56")).toEqual({ firstName: "Ben Karl", lastName: "Muster" });
    expect(result.people.get("AB12")).toEqual({ firstName: "Anna", lastName: "Beispiel", email: "anna.beispiel@example.org" });
    expect(result.people.get("CD34")?.email).toBe("cem.groesse@example.org");
  });

  it("a second import of the same list changes nothing", () => {
    const first = applyImport(planImport(rows, existing, "AX23"), existing, { members: existing.members, register: [] }, ["EF56"]);
    const again = planImport(rows, { members: first.members, people: first.people }, "AX23");
    expect(again.added).toEqual([]);
    expect(again.leaving).toEqual([]);
    expect(again.known.every((k) => !k.isEmailChange)).toBe(true);
  });
});
