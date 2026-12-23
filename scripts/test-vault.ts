/**
 * Builds a separate test vault with invented data in out/test-vault (ignored by git), never in the school vault.
 * Usage: npm run test-vault            updates the plugin, keeps the data
 *        npm run test-vault -- --reset  also resets the data and the plugin settings
 *        npm run test-vault -- --reset --en  the same with English free texts (for the English screenshots)
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateStore } from "./dummy-store.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VAULT = join(ROOT, "out", "test-vault");
const STORE = join(VAULT, "Classbinder");
const KEY_FILE = "Schlüssel/dummy-key.csv";
const PLUGIN = join(VAULT, ".obsidian", "plugins", "classbinder");

const write = (path: string, content: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
};

const reset = process.argv.includes("--reset");
// --en: free texts of the invented data (additions, remarks, subjects) in English, for the English screenshots.
const language = process.argv.includes("--en") ? "en" : "de";
// Exported PDFs carry (dummy) names; the privacy guard forbids PDFs anywhere in the repository folder.
if (reset) for (const folder of [STORE, join(VAULT, "Benotungen")]) rmSync(folder, { recursive: true, force: true });
if (!existsSync(STORE)) {
  const { files, keyFile } = generateStore(language);
  for (const [path, content] of Object.entries(files)) write(join(STORE, path), content);
  write(join(VAULT, KEY_FILE), keyFile);
}
mkdirSync(PLUGIN, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) cpSync(join(ROOT, "dist", "plugin", file), join(PLUGIN, file));
if (reset || !existsSync(join(PLUGIN, "data.json"))) {
  write(join(PLUGIN, "data.json"), JSON.stringify({ storeFolder: "Classbinder", keyFile: KEY_FILE, showNames: true, teacherName: language === "en" ? "A. Test teacher" : "A. Testlehrkraft" }, null, 2) + "\n");
}
write(join(VAULT, ".obsidian", "community-plugins.json"), JSON.stringify(["classbinder"]) + "\n");
write(
  join(VAULT, "Start.md"),
  [
    "# Test-Vault Classbinder",
    "",
    "Nur erfundene Daten. Öffnen: Symbol mit dem Doktorhut links oder Befehlspalette → „Classbinder: Ansicht öffnen“.",
    "",
    "- Datenablage: Ordner `Classbinder/`",
    "- Schlüsseldatei (erfundene Namen): `Schlüssel/dummy-key.csv`",
    "- Zurücksetzen: im Repository `npm run test-vault -- --reset`",
    "",
  ].join("\n"),
);
console.log(`Test-Vault bereit: ${VAULT}${reset ? " (Daten zurückgesetzt)" : ""}`);
