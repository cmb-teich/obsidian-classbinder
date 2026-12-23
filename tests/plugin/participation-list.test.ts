import { describe, expect, it } from "vitest";
import {
  clampDates,
  keyListHtml,
  listPeople,
  membersOn,
  pageSizes,
  participationListFileName,
  participationListHtml,
  overviewRowHeight,
  rowHeight,
  ROWS_PER_PAGE,
} from "../../plugin/src/participation-list.js";
import { inLanguage } from "../../src/core/index.js";

const names = (count: number) => Array.from({ length: count }, (_, i) => `Testperson ${String(i + 1).padStart(2, "0")}`);
const list = (count: number, dates = 1) => ({ className: "AX23", subject: "D", term: "1. Halbjahr 2026/27", names: names(count), template: dates === 1 ? ("lesson" as const) : ("overview" as const), dates });
const rowsOf = (html: string) => html.match(/<tr style=/g)?.length ?? 0;
const pagesOf = (html: string) => html.match(/<article class="page/g)?.length ?? 0;

describe("participation list", () => {
  it("keeps up to 32 names on one page with rows of at least 7 mm", () => {
    for (const count of [12, 24, 30, ROWS_PER_PAGE]) {
      const html = participationListHtml(list(count));
      expect(pagesOf(html)).toBe(1);
      expect(rowsOf(html)).toBe(count);
    }
    expect(rowHeight(30)).toBeGreaterThanOrEqual(7);
    expect(rowHeight(ROWS_PER_PAGE)).toBeGreaterThanOrEqual(6.8);
    expect(rowHeight(5)).toBeLessThanOrEqual(11);
  });

  it("spreads more than 32 names evenly over pages with the heading repeated", () => {
    expect(pageSizes(33)).toEqual([17, 16]);
    expect(pageSizes(64)).toEqual([32, 32]);
    expect(pageSizes(65)).toEqual([22, 22, 21]);
    const html = participationListHtml(list(33));
    expect(pagesOf(html)).toBe(2);
    expect(html.match(/<h1>Mitarbeit<\/h1>/g)).toHaveLength(2);
    expect(html).toContain("Seite 2 von 2");
    expect(html).toContain('<td class="nr">33</td>');
  });

  it("has digits to circle, an E box and a remark column for one lesson", () => {
    const html = participationListHtml(list(3));
    expect(html).toContain("<span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span>");
    expect(html).toContain('class="excused"');
    expect(html).toContain("Bemerkung");
    expect(html).toContain('class="value line"');
  });

  it("has one empty column per lesson and no remark column for several lessons", () => {
    const html = participationListHtml(list(3, 5));
    expect(html.match(/<th class="when/g)).toHaveLength(5);
    expect(html.match(/<td class="when[^"]*"><\/td>/g)).toHaveLength(15);
    expect(html).toContain("Datum →");
    expect(html).not.toContain("Bemerkung</th>");
    expect(html).not.toContain("<span>6</span>");
  });

  it("keeps one wide empty column on an overview sheet for a single lesson, with neutral instructions", () => {
    const html = participationListHtml({ ...list(3), template: "overview", dates: 1 });
    expect(html.match(/<th class="when/g)).toHaveLength(1);
    expect(html).not.toContain("<span>6</span>");
    expect(html).toContain("Eigene Zeichen oder Noten");
  });

  it("fits 16 upright date columns, marks every fifth and keeps 32 names on one page", () => {
    const html = participationListHtml(list(ROWS_PER_PAGE, 16));
    expect(pagesOf(html)).toBe(1);
    expect(html.match(/<th class="when group">/g)).toHaveLength(3);
    expect(overviewRowHeight(ROWS_PER_PAGE)).toBeGreaterThanOrEqual(6.5);
  });

  it("allows 1 to 16 lessons", () => {
    expect([0, 1, 4, 16, 17, Number.NaN].map(clampDates)).toEqual([1, 1, 4, 16, 16, 1]);
  });

  it("escapes names and shows nothing but the names", () => {
    const html = participationListHtml({ ...list(0), names: ["<b>Testperson</b> & Co"] });
    expect(html).toContain("&lt;b&gt;Testperson&lt;/b&gt; &amp; Co");
    expect(html).not.toContain("<b>Testperson");
  });

  it("lists only who belongs to the class on that day, sorted by last name", () => {
    const rows = [
      { studentId: "B1", label: "Testperson B", sortKey: "B" },
      { studentId: "A1", label: "Testperson A", sortKey: "A" },
      { studentId: "C1", label: "Testperson C", sortKey: "C" },
      { studentId: "D1", label: "Testperson D", sortKey: "D" },
    ];
    const memberships = [
      { studentId: "A1", from: "2026-08-01" },
      { studentId: "B1", from: "2026-08-01", to: "2026-12-21" },
      { studentId: "C1", from: "2027-01-10" },
      { studentId: "D1", from: "2026-08-01", to: "2026-12-22" },
    ];
    expect(membersOn(rows, memberships, "2026-12-22").map((r) => r.studentId)).toEqual(["A1", "D1"]);
    expect(membersOn(rows, undefined, "2026-12-22").map((r) => r.studentId)).toEqual(["A1", "B1", "C1", "D1"]);
  });

  it("speaks English and names the file", () => {
    const html = inLanguage("en", () => participationListHtml(list(2, 2), "en"));
    expect(html).toContain("<h1>Participation</h1>");
    expect(html).toContain('lang="en"');
    expect(participationListFileName("AX23", "D", "2026/27-1")).toBe("Mitarbeitsliste AX23 D 2026-27-1.pdf");
  });

  const rows = ["K3", "A2", "M1"].map((studentId) => ({ studentId }));
  const names = new Map([["K3", "Anna Zorn"], ["A2", "Ben Adler"], ["M1", "Cem Mann"]]);
  const sortKeys = new Map([["K3", "Zorn Anna"], ["A2", "Adler Ben"], ["M1", "Mann Cem"]]);

  it("orders a covered list by code, so the alphabet does not reveal who is who", () => {
    const covered = listPeople(rows, undefined, "2026-12-22", names, sortKeys, "ids");
    expect(covered.map((p) => p.label)).toEqual(["A2", "K3", "M1"]);
    expect(covered.map((p) => p.name)).toEqual(["Ben Adler", "Anna Zorn", "Cem Mann"]);
    expect(listPeople(rows, undefined, "2026-12-22", names, sortKeys, "names").map((p) => p.label)).toEqual(["Ben Adler", "Cem Mann", "Anna Zorn"]);
  });

  it("heads the name column with the code and prints no name on a covered sheet", () => {
    const html = participationListHtml({ ...list(0), names: ["A2", "K3"], display: "ids" });
    expect(html).toContain("<th>Kürzel</th>");
    expect(html).not.toContain("Testperson");
    expect(html).not.toContain("<th>Name</th>");
  });

  it("prints a code list with number, code and name in the order of the covered sheets, up to 32 on a page", () => {
    const people = listPeople(rows, undefined, "2026-12-22", names, sortKeys, "ids");
    const html = keyListHtml({ className: "AX23", subject: "D", term: "1. Halbjahr 2026/27", entries: people.map((p) => ({ studentId: p.studentId, name: p.name })) });
    expect(html).toContain("<h1>Kürzelliste</h1>");
    expect(html).toContain('<td class="nr">1</td><td class="code">A2</td>');
    expect(html).toContain("Ben Adler");
    expect(html).toContain("Getrennt von den Mitarbeitslisten aufbewahren");
    const many = keyListHtml({ className: "AX23", subject: "D", term: "t", entries: Array.from({ length: ROWS_PER_PAGE }, (_, i) => ({ studentId: `S${i}`, name: `Testperson ${i}` })) });
    expect(pagesOf(many)).toBe(1);
    expect(rowsOf(many)).toBe(ROWS_PER_PAGE);
    expect(pagesOf(keyListHtml({ className: "A", subject: "B", term: "t", entries: Array.from({ length: 33 }, (_, i) => ({ studentId: `S${i}`, name: "N" })) }))).toBe(2);
  });

  it("names the files without a person's name", () => {
    expect(participationListFileName("AX23", "D", "2026/27-1", "key")).toBe("Kürzelliste AX23 D 2026-27-1.pdf");
    expect(inLanguage("en", () => keyListHtml({ className: "AX23", subject: "D", term: "t", entries: [] }))).toContain("<h1>Code list</h1>");
  });
});
