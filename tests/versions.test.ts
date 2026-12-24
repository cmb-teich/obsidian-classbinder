import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;

describe("release files agree on the version", () => {
  const version = String(json("manifest.json").version);

  it("has the same version in manifest, package and lock file", () => {
    expect(json("package.json").version).toBe(version);
    const lock = json("package-lock.json") as { version: string; packages: { "": { version: string } } };
    expect(lock.version).toBe(version);
    expect(lock.packages[""].version).toBe(version);
  });

  it("lists the version in versions.json with the minimum app version of the manifest", () => {
    expect(json("versions.json")[version]).toBe(json("manifest.json").minAppVersion);
  });

  it("has release notes and a changelog section for the version", () => {
    expect(existsSync(`release-notes/${version}.md`)).toBe(true);
    expect(readFileSync("CHANGELOG.md", "utf8")).toMatch(new RegExp(`^## ${version.replaceAll(".", "\\.")} – `, "m"));
  });
});
