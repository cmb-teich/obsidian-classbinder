import { readdirSync, readFileSync } from "node:fs";

/** The source of the grades view: the shell (view.ts) and its modules (view-*.ts), for the tests that check wiring in the code. */
export const viewSource = (): string =>
  readdirSync("plugin/src")
    .filter((name) => name === "view.ts" || /^view-.*\.ts$/.test(name))
    .sort()
    .map((name) => readFileSync(`plugin/src/${name}`, "utf8"))
    .join("\n");
