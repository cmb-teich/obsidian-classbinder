import { Notice, Setting, type App, type TextComponent } from "obsidian";
import { messages } from "../../src/core/index.js";
import { toSettingsPath } from "./file-access.js";
import { FileSuggest, FolderSuggest } from "./folder-suggest.js";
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
export function addPathField(setting: Setting, options: PathFieldOptions): { setValue: (value: string) => void } {
  const { app } = options;
  let field: TextComponent | null = null;
  let reveal: (() => void) | null = null;
  setting.addText((input) => {
    field = input;
    input.inputEl.addClass("classbinder-path-input");
    if (options.placeholder) input.setPlaceholder(options.placeholder);
    input.setValue(options.value).onChange((value) => void options.onChange(value));
    if (options.suggestFromVault) {
      reveal = (options.kind === "folder" ? new FolderSuggest(app, input.inputEl) : new FileSuggest(app, input.inputEl, options.extensions ?? [])).reveal;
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
  return { setValue: (value) => field?.setValue(value) };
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
