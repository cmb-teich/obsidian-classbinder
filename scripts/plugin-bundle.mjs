// The esbuild settings of the plugin bundle, shared by the normal build (build-plugin.mjs) and by the check build with a
// forced interface language. The output depends only on the sources and the lock file: no timestamps, no absolute paths,
// no source map.
import { readFileSync } from "node:fs";
import { build } from "esbuild";

// A release carries only main.js, manifest.json and styles.css, so the licence of the bundled zod travels inside main.js.
const ZOD_LICENCE = readFileSync("node_modules/zod/LICENSE", "utf8").replaceAll("*/", "* /");
const LANGUAGES = ["de", "en"];

/** Where a build with a forced language goes: never into dist/ (the release) and never next to the manifest. */
export const forcedBuildFolder = (language) => `out/force-language-${language}`;

/**
 * Without `forceLanguage` the constant in main.ts is replaced by `undefined`, which esbuild removes again: the bundle is the
 * same as one made without the constant. With a language the plugin ignores Obsidian's language; for pictures only.
 */
export async function bundlePlugin({ outfile, forceLanguage }) {
  if (forceLanguage !== undefined && !LANGUAGES.includes(forceLanguage)) throw new Error(`CLASSBINDER_FORCE_LANGUAGE must be one of ${LANGUAGES.join(", ")}, not "${forceLanguage}".`);
  await build({
    entryPoints: ["plugin/src/main.ts"],
    bundle: true,
    format: "cjs",
    platform: "browser",
    target: "es2022",
    outfile,
    external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
    define: { CLASSBINDER_FORCE_LANGUAGE: forceLanguage === undefined ? "undefined" : JSON.stringify(forceLanguage) },
    logLevel: "warning",
    minify: true,
    legalComments: "eof",
    banner: { js: `/*! Classbinder, MIT licence. This file bundles zod:\n\n${ZOD_LICENCE}*/` },
  });
}
