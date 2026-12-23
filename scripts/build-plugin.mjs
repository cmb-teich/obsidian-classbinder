// Bundles the Obsidian plugin into dist/plugin/ (main.js, manifest.json, styles.css).
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { build } from "esbuild";

const OUT = "dist/plugin";
// A release carries only main.js, manifest.json and styles.css, so the licence of the bundled zod travels inside main.js.
const ZOD_LICENCE = readFileSync("node_modules/zod/LICENSE", "utf8").replaceAll("*/", "* /");
mkdirSync(OUT, { recursive: true });
await build({
  entryPoints: ["plugin/src/main.ts"],
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2022",
  outfile: `${OUT}/main.js`,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  logLevel: "warning",
  minify: true,
  legalComments: "eof",
  banner: { js: `/*! Classbinder, MIT licence. This file bundles zod:\n\n${ZOD_LICENCE}*/` },
});
// The manifest lives in the repository root (the community directory looks for it there); the styles stay with the plugin.
copyFileSync("manifest.json", `${OUT}/manifest.json`);
copyFileSync("plugin/styles.css", `${OUT}/styles.css`);
