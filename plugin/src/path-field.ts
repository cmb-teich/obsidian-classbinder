import { Notice, Setting, TFolder, type App, type TextComponent } from "obsidian";
import { messages } from "../../src/core/index.js";
import { toSettingsPath } from "./file-access.js";
import { attachPathSuggest } from "./path-suggest.js";
import { styleButton } from "./admin-rows.js";

const text = messages.plugin.settings;

export interface PathFieldOptions {
  app: App;
  value: string;
  placeholder?: string;
  /** What is chosen: a folder, or a file (with the extensions the vault suggestions and the dialog offer; none = any). */
  kind: "folder" | "file";
  extensions?: readonly string[];
  /** The vault's own suggestions: folders or files. Off for programs outside the vault. */
  suggestFromVault: boolean;
  /** Title of the system dialog. */
  chooseTitle: string;
  /** "vault": only a place inside the vault. "anywhere": inside as a vault path (when asked for), outside as a full path. */
  where: "vault" | "anywhere";
  /** A chosen place inside the vault is kept as a vault path; off where the path is read from the disk (programs, templates). */
  keepInsideAsVaultPath: boolean;
  /** Tooltip of the ✕ button; none = no such button. */
  clearTooltip?: string;
  /** Called for a typed, suggested, chosen or cleared value. */
  onChange: (value: string) => void | Promise<void>;
}

/** The one look and behaviour of every path in the settings: text field (list of vault places on a click), choose button, optional ✕. */
export function addPathField(setting: Setting, options: PathFieldOptions): { setValue: (value: string) => void; inputEl: HTMLInputElement } {
  const { app } = options;
  let field: TextComponent | null = null;
  let reveal: (() => void) | null = null;
  let inputEl: HTMLInputElement | null = null;
  // Marks the row, so the stylesheet can restyle it in medium panes without the costly :has selector.
  setting.settingEl.addClass("classbinder-path-setting");
  setting.addText((input) => {
    field = input;
    inputEl = input.inputEl;
    input.inputEl.addClass("classbinder-path-input");
    if (options.placeholder) input.setPlaceholder(options.placeholder);
    input.setValue(options.value);
    // Saved when the user is done (leaves the field, Enter, takes a suggestion), not on every key:
    // saving redraws the administration and would take the field away while typing.
    input.inputEl.addEventListener("change", () => {
      const value = input.getValue();
      // A folder suggested from the vault where the program wants a full path on the disk.
      const full = options.keepInsideAsVaultPath ? value : fullPath(value, vaultPath(app));
      if (full !== value) input.setValue(full);
      void options.onChange(full);
    });
    if (options.suggestFromVault) {
      const isFolder = options.kind === "folder";
      reveal = attachPathSuggest(input.inputEl, {
        app,
        entries: () => (isFolder ? vaultFolders(app) : vaultFiles(app, options.extensions ?? [])),
        emptyText: isFolder ? text.noFolders : text.noCsvFiles,
      }).reveal;
    }
  });
  const apply = async (value: string) => {
    field?.setValue(value);
    await options.onChange(value);
  };
  setting.addButton((button) => {
    styleButton(button.buttonEl, text.keyFileChoose, options.kind === "folder" ? "folder-open" : "file-search");
    button.onClick(async () => {
      const chosen = chooseInDialog(dialogOptions(options, startPlace(field?.getValue() ?? "", vaultPath(app))));
      // No system dialog (phone, tablet): the same button shows the places of the vault.
      if (chosen === undefined) return reveal ? reveal() : void new Notice(text.keyFileChooseDesktopOnly);
      if (chosen === null) return;
      const path = toSettingsPath(chosen, options, vaultPath(app));
      if (path === null) return void new Notice(text.pathMustBeInVault);
      await apply(path);
    });
  });
  if (options.clearTooltip) {
    setting.addExtraButton((button) => button.setIcon("x").setTooltip(options.clearTooltip!).onClick(() => void apply("")));
  } else {
    // Keeps the place of the ✕, so the fields of all paths line up.
    setting.addExtraButton((button) => {
      button.setIcon("x").setDisabled(true);
      button.extraSettingsEl.addClass("classbinder-path-spacer");
      button.extraSettingsEl.setAttr("aria-hidden", "true");
    });
  }
  return { setValue: (value) => void field?.setValue(value), inputEl: inputEl! };
}

/** The folders of the vault, not the hidden ones. */
function vaultFolders(app: App): string[] {
  return app.vault
    .getAllLoadedFiles()
    .filter((f): f is TFolder => f instanceof TFolder && !f.isRoot() && !f.path.split("/").some((part) => part.startsWith(".")))
    .map((f) => f.path)
    .sort((a, b) => a.localeCompare(b, "de"));
}

/** The files of the vault with one of the extensions. */
function vaultFiles(app: App, extensions: readonly string[]): string[] {
  return app.vault
    .getFiles()
    .filter((f) => extensions.includes(f.extension.toLowerCase()))
    .map((f) => f.path)
    .sort((a, b) => a.localeCompare(b, "de"));
}

/** A vault path made absolute; a full path (/… or ~/…) and an empty field stay as they are. */
function fullPath(value: string, vault: string): string {
  const place = value.trim();
  if (place === "" || place.startsWith("/") || place.startsWith("~") || vault === "") return value;
  return `${vault.replace(/\/+$/, "")}/${place}`;
}

/** Where the dialog starts: the place now in the field, else the vault; never the system's last folder. */
function startPlace(value: string, vault: string): string | undefined {
  const place = value.trim();
  if (place === "") return vault || undefined;
  if (place.startsWith("~")) return undefined;
  return place.startsWith("/") ? place : vault ? `${vault.replace(/\/+$/, "")}/${place}` : undefined;
}

function dialogOptions(options: PathFieldOptions, defaultPath: string | undefined): object {
  const extensions = options.extensions ?? [];
  return {
    title: options.chooseTitle,
    ...(defaultPath ? { defaultPath } : {}),
    properties: [options.kind === "folder" ? "openDirectory" : "openFile"],
    ...(extensions.length > 0 ? { filters: [{ name: extensions.join(", ").toUpperCase(), extensions: [...extensions] }] } : {}),
  };
}

/** The vault's folder on the disk; empty on phones and tablets. */
function vaultPath(app: App): string {
  const adapter = app.vault.adapter as { getBasePath?: () => string };
  return adapter.getBasePath?.() ?? "";
}

/** The system's open dialog: the chosen path, null when cancelled, undefined without a desktop. */
function chooseInDialog(options: object): string | null | undefined {
  const req = (window as unknown as { require?: (id: string) => unknown }).require;
  if (!req) return undefined;
  try {
    const remote = req("@electron/remote") as { dialog: { showOpenDialogSync(options: object): string[] | undefined } };
    const chosen = remote.dialog.showOpenDialogSync(options);
    return chosen?.[0] ?? null;
  } catch {
    return undefined;
  }
}
