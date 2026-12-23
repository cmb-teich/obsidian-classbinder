// Obsidian's own rules (eslint-plugin-obsidianmd, recommended set) for the plugin code.
import { fileURLToPath } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

const root = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig([
  globalIgnores(["**/node_modules", "dist", "out", "docs", "fixtures", "scripts", "tests", "src", "lint", "**/*.mjs", "vitest.config.ts", "package-lock.json", "tsconfig*.json"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { project: ["./tsconfig.plugin.json"], tsconfigRootDir: root } } },
]);
