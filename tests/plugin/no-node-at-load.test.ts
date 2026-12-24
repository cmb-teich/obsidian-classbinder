import { build } from "esbuild";
import { describe, expect, it } from "vitest";

// The plugin runs on phones, where Node and Electron do not exist: loading main.js must not need them.
const NODE_MODULES = ["fs", "path", "os", "child_process", "crypto", "electron", "url", "util", "stream", "buffer"];

async function bundle(): Promise<{ code: string; externals: string[] }> {
  const result = await build({
    entryPoints: ["plugin/src/main.ts"],
    bundle: true,
    format: "cjs",
    platform: "browser",
    target: "es2022",
    write: false,
    metafile: true,
    logLevel: "silent",
    external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  });
  const externals = Object.values(result.metafile.inputs).flatMap((input) => input.imports.filter((i) => i.external).map((i) => i.path));
  return { code: result.outputFiles?.[0]?.text ?? "", externals: [...new Set(externals)] };
}

describe("loading the plugin without Node", () => {
  it("imports nothing but Obsidian and the editor packages when it loads", async () => {
    const { externals } = await bundle();
    const forbidden = externals.filter((path) => NODE_MODULES.includes(path.replace(/^node:/, "")));
    expect(forbidden).toEqual([]);
  });

  it("asks for Node modules only inside functions, never while the bundle runs", async () => {
    const { code } = await bundle();
    const topLevelRequire = new RegExp(`^(?:var|let|const)\\s+\\w+\\s*=\\s*require\\(["'](?:node:)?(?:${NODE_MODULES.join("|")})["']\\)`, "m");
    expect(code).not.toMatch(topLevelRequire);
  });
});
