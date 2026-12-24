import { describe, expect, it } from "vitest";
import { printHtml, printPdf, type PrintWindow, type Environment } from "../../plugin/src/pdf-export.js";

/** A stand-in for the hidden window of Obsidian: no print dialog is ever opened. */
function fakeWindow(answer: { success: boolean; reason?: string } | "throw") {
  const log = { loaded: "", options: undefined as Record<string, unknown> | undefined, destroyed: 0, pdfs: 0 };
  const win: PrintWindow = {
    loadURL: async (url) => void (log.loaded = url),
    webContents: {
      printToPDF: async () => {
        log.pdfs += 1;
        return new Uint8Array([1]);
      },
      print: (options: object, callback) => {
        log.options = options as Record<string, unknown>;
        if (answer === "throw") throw new Error("Invalid print settings");
        callback(answer.success, answer.reason ?? "");
      },
    },
    destroy: () => void (log.destroyed += 1),
  };
  return { win, log };
}

describe("plugin: printing through the print dialog of the system", () => {
  it("opens the dialog of the system (not silent) with A4, background and the orientation of the sheet", async () => {
    const { win, log } = fakeWindow({ success: true });
    await expect(printHtml("<p>x</p>", { landscape: true }, () => win)).resolves.toBe("printed");
    expect(log.options).toMatchObject({ silent: false, printBackground: true, pageSize: "A4", landscape: true });
    expect(log.loaded).toContain(encodeURIComponent("<p>x</p>"));
    expect(log.pdfs).toBe(0);
  });

  it("prints a portrait sheet in portrait", async () => {
    const { win, log } = fakeWindow({ success: true });
    await printHtml("<p>x</p>", { landscape: false }, () => win);
    expect(log.options).toMatchObject({ landscape: false });
  });

  it("is no error when the dialog is cancelled, and closes the window", async () => {
    const { win, log } = fakeWindow({ success: false, reason: "Print job canceled" });
    await expect(printHtml("<p>x</p>", { landscape: false }, () => win)).resolves.toBe("cancelled");
    expect(log.destroyed).toBe(1);
  });

  it("reports a real failure and still closes the window", async () => {
    const failed = fakeWindow({ success: false, reason: "Print job failed" });
    await expect(printHtml("<p>x</p>", { landscape: false }, () => failed.win)).rejects.toThrow("Print job failed");
    expect(failed.log.destroyed).toBe(1);
    const thrown = fakeWindow("throw");
    await expect(printHtml("<p>x</p>", { landscape: false }, () => thrown.win)).rejects.toThrow("Invalid print settings");
    expect(thrown.log.destroyed).toBe(1);
  });

  it("saves as PDF with the same window type, and closes it, without a print dialog", async () => {
    const { win, log } = fakeWindow({ success: true });
    const files = new Map<string, Uint8Array>();
    const env = {
      fs: { promises: { mkdir: async () => undefined, writeFile: async (path: string, data: Uint8Array) => void files.set(path, data) } },
    } as unknown as Environment;
    await printPdf(env, "<p>x</p>", "/out/x.pdf", () => win);
    expect([...files.keys()]).toEqual(["/out/x.pdf"]);
    expect(log.pdfs).toBe(1);
    expect(log.options).toBeUndefined();
    expect(log.destroyed).toBe(1);
  });
});
