/** A small stand-in for the parts of Obsidian that the notes service uses: a vault of text files and folders, a file manager, leaves. */

export class TFile {
  constructor(readonly vault: FakeVault, public path: string) {}
  get name(): string {
    return this.path.slice(this.path.lastIndexOf("/") + 1);
  }
  get extension(): string {
    const dot = this.name.lastIndexOf(".");
    return dot < 0 ? "" : this.name.slice(dot + 1);
  }
  get basename(): string {
    const dot = this.name.lastIndexOf(".");
    return dot < 0 ? this.name : this.name.slice(0, dot);
  }
}

export class TFolder {
  constructor(readonly vault: FakeVault, public path: string) {}
  get children(): (TFile | TFolder)[] {
    return this.vault.childrenOf(this.path);
  }
}

export class MarkdownView {
  file: TFile | null = null;
  editor = { cursor: { line: 0, ch: 0 } } as unknown as { getValue(): string; getLine(n: number): string; focus(): void; setCursor(p: unknown): void; scrollIntoView(a: unknown, b: boolean): void };
  containerEl = { win: { requestAnimationFrame: (f: () => void) => f(), setTimeout: (f: () => void) => f() } };
  constructor(readonly leaf: Leaf, file: TFile | null, private readonly vault: FakeVault) {
    this.file = file;
    const view = this;
    this.editor = {
      getValue: () => (view.file ? vault.text(view.file.path) ?? "" : ""),
      getLine: (n: number) => (vault.text(view.file!.path) ?? "").split(/\r?\n/)[n] ?? "",
      focus: () => undefined,
      setCursor: () => undefined,
      scrollIntoView: () => undefined,
    };
  }
}

export class Leaf {
  view: MarkdownView | { file?: undefined } = { file: undefined };
  detached = false;
  constructor(private readonly vault: FakeVault) {}
  async openFile(file: TFile): Promise<void> {
    this.view = new MarkdownView(this, file, this.vault);
  }
  detach(): void {
    this.detached = true;
    this.vault.leaves = this.vault.leaves.filter((l) => l !== this);
  }
}

export const normalizePath = (path: string): string => path.replace(/\/+/g, "/").replace(/^\/|\/$/g, "");

export class FakeVault {
  private readonly texts = new Map<string, string>();
  private readonly dirs = new Set<string>();
  /** Files that exist but are not shown to the vault (dot files), as the adapter lists them. */
  readonly hidden = new Set<string>();
  leaves: Leaf[] = [];
  trashed: string[] = [];
  /** A file system that does not tell A from a (macOS default). */
  caseInsensitive = false;
  /** Paths for which renaming fails, to test a failure in the middle of a run. */
  failRename = new Set<string>();

  text(path: string): string | undefined {
    return this.texts.get(path);
  }
  put(path: string, content: string): void {
    this.ensureDirs(path);
    this.texts.set(path, content);
  }
  paths(): string[] {
    return [...this.texts.keys()].sort();
  }
  folderPaths(): string[] {
    return [...this.dirs].sort();
  }
  private ensureDirs(path: string): void {
    const parts = path.split("/");
    parts.pop();
    for (let i = 1; i <= parts.length; i++) this.dirs.add(parts.slice(0, i).join("/"));
  }
  private same(a: string, b: string): boolean {
    return this.caseInsensitive ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
  private taken(path: string): boolean {
    return [...this.texts.keys(), ...this.dirs].some((p) => this.same(p, path));
  }
  childrenOf(folder: string): (TFile | TFolder)[] {
    const direct = (path: string) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes("/");
    return [...[...this.dirs].filter(direct).map((p) => new TFolder(this, p)), ...[...this.texts.keys()].filter(direct).map((p) => new TFile(this, p))];
  }

  getFileByPath = (path: string): TFile | null => (this.texts.has(path) ? new TFile(this, path) : null);
  getFolderByPath = (path: string): TFolder | null => (this.dirs.has(path) ? new TFolder(this, path) : null);
  getAbstractFileByPath = (path: string): TFile | TFolder | null => this.getFileByPath(path) ?? this.getFolderByPath(path);
  async create(path: string, content: string): Promise<TFile> {
    if (this.taken(path)) throw new Error("File already exists.");
    this.put(path, content);
    return new TFile(this, path);
  }
  async createFolder(path: string): Promise<TFolder> {
    if (this.taken(path)) throw new Error("Folder already exists.");
    this.ensureDirs(`${path}/x`);
    return new TFolder(this, path);
  }
  async read(file: TFile): Promise<string> {
    return this.texts.get(file.path) ?? "";
  }
  cachedRead = (file: TFile): Promise<string> => this.read(file);
  async process(file: TFile, fn: (text: string) => string): Promise<string> {
    const next = fn(this.texts.get(file.path) ?? "");
    this.texts.set(file.path, next);
    return next;
  }
  adapter = {
    list: async (path: string): Promise<{ files: string[]; folders: string[] }> => ({
      files: [...this.texts.keys(), ...this.hidden].filter((p) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes("/")),
      folders: [...this.dirs].filter((p) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes("/")),
    }),
  };
  getConfig = (): unknown => "system";
}

export class FakeApp {
  readonly vault = new FakeVault();
  workspace = {
    getLeavesOfType: () => this.vault.leaves,
    getLeaf: () => {
      const leaf = new Leaf(this.vault);
      this.vault.leaves.push(leaf);
      return leaf;
    },
    setActiveLeaf: () => undefined,
  };
  fileManager = {
    renameFile: async (file: TFile, target: string): Promise<void> => {
      const v = this.vault;
      if (v.failRename.has(file.path)) throw new Error("rename failed");
      if (v["taken"](target)) throw new Error("Destination file already exists!");
      v.put(target, v.text(file.path) ?? "");
      v["texts"].delete(file.path);
      file.path = target;
    },
    trashFile: async (item: TFile | TFolder): Promise<void> => {
      const v = this.vault;
      if (item instanceof TFolder) {
        // Obsidian would trash the contents too: a test must never get here with a folder that holds anything.
        if (item.children.length > 0) throw new Error(`trashed a folder with content: ${item.path}`);
        v["dirs"].delete(item.path);
      } else {
        v["texts"].delete(item.path);
      }
      v.trashed.push(item.path);
    },
  };
}
