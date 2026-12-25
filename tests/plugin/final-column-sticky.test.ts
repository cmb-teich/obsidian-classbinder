import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("plugin/styles.css", "utf8");

describe("plugin: the final grade column", () => {
  it("stays at the right edge at every width, not only in a narrow container (the side panel narrows the table too)", () => {
    const rule = css.indexOf(".classbinder-table td.classbinder-final {");
    expect(rule).toBeGreaterThan(-1);
    const before = css.slice(0, rule);
    // outside every @container block: the braces opened before it are all closed again
    const opened = (before.match(/\{/g) ?? []).length;
    const closed = (before.match(/\}/g) ?? []).length;
    expect(opened).toBe(closed);
    const body = css.slice(rule, css.indexOf("}", rule));
    expect(body).toContain("position: sticky");
    expect(body).toContain("right: 0");
    expect(body).toContain("background-color");
  });

  it("keeps the sticky cells opaque on hover and selection, so the grades under them do not shine through", () => {
    for (const selector of [
      ".classbinder-row:hover td.classbinder-final",
      ".classbinder-row.is-selected td.classbinder-final",
      ".classbinder-row:hover th.classbinder-name",
      ".classbinder-row.is-selected th.classbinder-name",
    ]) {
      const at = css.indexOf(`${selector} {`);
      expect(at, selector).toBeGreaterThan(-1);
      const body = css.slice(at, css.indexOf("}", at));
      expect(body, selector).toContain("background-image: linear-gradient");
      expect(body, selector).not.toContain("background-color");
    }
  });
});
