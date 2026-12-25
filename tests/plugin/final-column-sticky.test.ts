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
});
