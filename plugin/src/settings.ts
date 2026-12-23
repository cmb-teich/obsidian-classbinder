import { PluginSettingTab, Setting, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import type ClassbinderPlugin from "./main.js";

export { DEFAULT_SETTINGS, migrateSettings, settingsNeedSaving, type PluginSettings } from "./settings-data.js";

const text = messages.plugin.settings;

/** Obsidian's own settings page: everything lives in the administration, this page only leads there. */
export class ClassbinderSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ClassbinderPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName(messages.plugin.tabs.admin)
      .setDesc(text.moved)
      .addButton((button) =>
        button.setButtonText(text.openAdmin).setCta().onClick(() => {
          // The settings window covers the workspace; close it so the administration is seen.
          (this.app as unknown as { setting?: { close(): void } }).setting?.close();
          void this.plugin.openAdmin("data");
        }),
      );
  }
}
