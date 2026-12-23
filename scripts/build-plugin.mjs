// Bundles the Obsidian plugin: main.js in the repository root (where Obsidian and the community directory expect it,
// git ignores it) and a copy of the three release files in dist/plugin/. The output depends only on the sources and
// the lock file: no timestamps, no absolute paths, no source map.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { build } from "esbuild";

const OUT = "dist/plugin";
const BUNDLE = "main.js";
// A release carries only main.js, manifest.json and styles.css, so the licence of the bundled zod travels inside main.js.
const ZOD_LICENCE = readFileSync("node_modules/zod/LICENSE", "utf8").replaceAll("*/", "* /");
mkdirSync(OUT, { recursive: true });
await build({
  entryPoints: ["plugin/src/main.ts"],
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2022",
  outfile: BUNDLE,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  logLevel: "warning",
  minify: true,
  legalComments: "eof",
  banner: { js: `/*! Classbinder, MIT licence. This file bundles zod:\n\n${ZOD_LICENCE}*/` },
});
// The manifest lives in the repository root (the community directory looks for it there); the styles stay with the plugin.
copyFileSync(BUNDLE, `${OUT}/main.js`);
copyFileSync("manifest.json", `${OUT}/manifest.json`);
copyFileSync("plugin/styles.css", `${OUT}/styles.css`);
