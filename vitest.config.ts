import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// The plugin bundles the Typst template as text (esbuild loader); tests load it the same way.
const typstAsText = {
  name: "typst-as-text",
  load(id: string) {
    return id.endsWith(".typ") ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};` : null;
  },
};

export default defineConfig({ plugins: [typstAsText], test: { include: ["tests/**/*.test.ts"], globalSetup: ["tests/support/global-setup.ts"] } });
