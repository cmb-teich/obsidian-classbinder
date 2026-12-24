// Bundles the Obsidian plugin: main.js in the repository root (where Obsidian and the community directory expect it,
// git ignores it) and a copy of the three release files in dist/plugin/. The output depends only on the sources and
// the lock file: no timestamps, no absolute paths, no source map.
//
// CLASSBINDER_FORCE_LANGUAGE=en (or de) makes a check build for pictures in another language: it goes to
// out/force-language-<language>/ and touches neither main.js nor dist/. Never set it for a release.
import { copyFileSync, mkdirSync } from "node:fs";
import { bundlePlugin, forcedBuildFolder } from "./plugin-bundle.mjs";

const forced = process.env.CLASSBINDER_FORCE_LANGUAGE || undefined;
// The manifest lives in the repository root (the community directory looks for it there); the styles stay with the plugin.
const copyFiles = (folder) => {
  copyFileSync("manifest.json", `${folder}/manifest.json`);
  copyFileSync("plugin/styles.css", `${folder}/styles.css`);
};

if (forced !== undefined) {
  const folder = forcedBuildFolder(forced);
  mkdirSync(folder, { recursive: true });
  await bundlePlugin({ outfile: `${folder}/main.js`, forceLanguage: forced });
  copyFiles(folder);
  console.log(`Check build with the language forced to "${forced}" in ${folder}; main.js and dist/ are untouched.`);
} else {
  const OUT = "dist/plugin";
  const BUNDLE = "main.js";
  mkdirSync(OUT, { recursive: true });
  await bundlePlugin({ outfile: BUNDLE });
  copyFileSync(BUNDLE, `${OUT}/main.js`);
  copyFiles(OUT);
}
