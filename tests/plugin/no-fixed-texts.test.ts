import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Display texts belong in src/core/messages.ts, so every language can replace them. */
const FOLDER = "plugin/src";
/** Strings that are data, not display texts: transliteration of names for file names. */
const ALLOWED = ['"AE"', '"OE"', '"UE"', '"SS"'];

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");

describe("plugin: no fixed display texts", () => {
  it("keeps German words out of the plugin code", () => {
    const found: string[] = [];
    for (const file of readdirSync(FOLDER).filter((f) => f.endsWith(".ts"))) {
      const code = withoutComments(readFileSync(join(FOLDER, file), "utf8"));
      for (const literal of code.match(/"[^"\n]*"|`[^`]*`/g) ?? []) {
        if (/[äöüÄÖÜß]/.test(literal) && !ALLOWED.some((a) => literal.includes(a))) found.push(`${file}: ${literal}`);
      }
    }
    expect(found).toEqual([]);
  });
});
