/**
 * Builds a separate test vault with invented data in out/test-vault (ignored by git), never in the school vault.
 * Usage: npm run test-vault            updates the plugin, keeps the data
 *        npm run test-vault -- --reset  also resets the data and the plugin settings
 *        npm run test-vault -- --reset --en  the same with English free texts (for the English screenshots)
 *        npm run test-vault -- --name "Classbinder Demo"  another folder name in out/ (default test-vault)
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultFolders } from "../plugin/src/settings-data.js";
import { generateStore } from "./dummy-store.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const nameAt = process.argv.indexOf("--name");
const VAULT = join(ROOT, "out", nameAt > 0 ? process.argv[nameAt + 1]! : "test-vault");
const PLUGIN = join(VAULT, ".obsidian", "plugins", "classbinder");

const write = (path: string, content: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
};

const reset = process.argv.includes("--reset");
// --en: free texts of the invented data (additions, remarks, subjects) in English, for the English screenshots.
const language = process.argv.includes("--en") ? "en" : "de";
const folders = defaultFolders(language);
const KEY_FILE = language === "en" ? "Keys/dummy-key.csv" : "Schlüssel/dummy-key.csv";
const STORE = join(VAULT, folders.store);
// Exported PDFs carry (dummy) names; the privacy guard forbids PDFs anywhere in the repository folder.
if (reset) for (const folder of [STORE, join(VAULT, folders.export)]) rmSync(folder, { recursive: true, force: true });
if (!existsSync(STORE)) {
  const { files, keyFile } = generateStore(language);
  for (const [path, content] of Object.entries(files)) write(join(STORE, path), content);
  write(join(VAULT, KEY_FILE), keyFile);
}
mkdirSync(PLUGIN, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) cpSync(join(ROOT, "dist", "plugin", file), join(PLUGIN, file));
if (reset || !existsSync(join(PLUGIN, "data.json"))) {
  write(join(PLUGIN, "data.json"), JSON.stringify({ storeFolder: folders.store, exportFolder: folders.export, keyFile: KEY_FILE, showNames: true, teacherName: language === "en" ? "A. Test teacher" : "A. Testlehrkraft" }, null, 2) + "\n");
}
write(join(VAULT, ".obsidian", "community-plugins.json"), JSON.stringify(["classbinder"]) + "\n");
write(
  join(VAULT, "Start.md"),
  [
    "# Test-Vault Classbinder",
    "",
    "Nur erfundene Daten. Öffnen: Symbol mit dem Doktorhut links oder Befehlspalette → „Classbinder: Öffnen“.",
    "",
    `- Datenablage: Ordner \`${folders.store}/\``,
    `- PDFs: Ordner \`${folders.export}/\``,
    "- Schlüsseldatei (erfundene Namen): `Schlüssel/dummy-key.csv`",
    "- Zurücksetzen: im Repository `npm run test-vault -- --reset`",
    "",
  ].join("\n"),
);
console.log(`Test-Vault bereit: ${VAULT}${reset ? " (Daten zurückgesetzt)" : ""}`);
