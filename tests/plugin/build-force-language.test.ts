import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error The build scripts are plain JavaScript modules without types.
import { bundlePlugin, forcedBuildFolder } from "../../scripts/plugin-bundle.mjs";

const dir = mkdtempSync(join(tmpdir(), "classbinder-bundle-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const bundle = async (name: string, forceLanguage?: string): Promise<string> => {
  const outfile = join(dir, name);
  await bundlePlugin({ outfile, forceLanguage });
  return readFileSync(outfile, "utf8");
};

describe("the build that forces the plugin language (only for checking pictures)", () => {
  it("builds the normal bundle the same way every time and without any trace of the switch", async () => {
    const first = await bundle("a.js");
    const second = await bundle("b.js", undefined);
    expect(second).toBe(first);
    expect(first).not.toContain("CLASSBINDER_FORCE_LANGUAGE");
  });

  it("changes the bundle only when a language is given, and the same way every time", async () => {
    const normal = await bundle("normal.js");
    const english = await bundle("en-1.js", "en");
    expect(english).not.toBe(normal);
    expect(await bundle("en-2.js", "en")).toBe(english);
    expect(english).not.toContain("CLASSBINDER_FORCE_LANGUAGE");
  });

  it("accepts only the languages the plugin has", async () => {
    await expect(bundle("x.js", "fr")).rejects.toThrow(/de|en/);
  });

  it("puts a forced build into its own folder, never into the release folder or next to the manifest", () => {
    expect(forcedBuildFolder("en")).toBe("out/force-language-en");
    expect(forcedBuildFolder("en").startsWith("dist")).toBe(false);
  });

  it("is never set by the workflows that build for a release or for checks", () => {
    for (const file of [".github/workflows/release.yml", ".github/workflows/ci.yml"]) expect(readFileSync(file, "utf8")).not.toContain("CLASSBINDER_FORCE_LANGUAGE");
    const scripts = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts;
    for (const [name, command] of Object.entries(scripts)) expect(command, name).not.toContain("CLASSBINDER_FORCE_LANGUAGE");
  });
});
