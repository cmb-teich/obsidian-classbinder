/** What can have a note in one class: the class itself, its own notes, its subjects and its students. Pure. */
import { notePath, safeFileName, schoolYearOf, type FolderNames, type NoteTarget } from "./notes.js";

export interface NoteListing {
  target: NoteTarget;
  /** What the row shows: a name only while names are shown, else the code. */
  title: string;
  path: string;
  /** The same file under the folder names of the other languages; an existing one wins over `path`. */
  alternatives: string[];
  /** What the quick search matches besides the title. */
  searchText: string;
}

export interface SectionInput {
  root: string;
  term: string;
  className: string;
  subjects: readonly string[];
  /** Names of subjects by code, from the subject list; a subject without one shows its code. */
  subjectNames?: ReadonlyMap<string, string>;
  studentIds: readonly string[];
  displayNames: ReadonlyMap<string, string>;
  sortKeys: ReadonlyMap<string, string>;
  showNames: boolean;
  names: FolderNames;
  /** The folder names of the other languages, for notes made while Obsidian was set to another language. */
  otherNames?: readonly FolderNames[];
  /** Titles of the own notes found in the class folder. */
  ownTitles: readonly string[];
}

export interface NoteSections {
  general: NoteListing;
  own: NoteListing[];
  subjects: NoteListing[];
  students: NoteListing[];
}

const collator = new Intl.Collator("de");

export function noteSections(input: SectionInput): NoteSections {
  const year = schoolYearOf(input.term);
  const { root, className, names } = input;
  const listing = (kind: NoteTarget["kind"], key: string, title: string, searchText = title, label?: string): NoteListing => ({
    target: { kind, key, className, year },
    title,
    path: notePath({ root, year, className, kind, key, label, names }),
    alternatives: (input.otherNames ?? []).map((other) => notePath({ root, year, className, kind, key, label, names: other })).filter((p) => p !== notePath({ root, year, className, kind, key, label, names })),
    searchText: `${className} ${searchText}`,
  });
  const studentKey = (id: string) => input.sortKeys.get(id) ?? input.displayNames.get(id) ?? "";
  // Students without a name in the key file come last, by code.
  const students = [...input.studentIds].sort((a, b) => {
    const [ka, kb] = [input.showNames ? studentKey(a) : "", input.showNames ? studentKey(b) : ""];
    if (ka === "" && kb === "") return collator.compare(a, b);
    if (ka === "") return 1;
    if (kb === "") return -1;
    return collator.compare(ka, kb) || collator.compare(a, b);
  });
  return {
    general: listing("general", "", names.general),
    own: [...input.ownTitles].sort(collator.compare).map((title) => listing("own", title, title)),
    subjects: [...input.subjects]
      .map((code) => {
        const name = input.subjectNames?.get(code);
        return { code, name, title: name ? `${name} (${code})` : code, search: name ? `${code} ${name}` : code };
      })
      .sort((a, b) => collator.compare(a.title, b.title))
      .map(({ code, name, title, search }) => listing("subject", code, title, search, name)),
    students: students.map((id) => {
      const name = input.showNames ? input.displayNames.get(id) : undefined;
      return listing("student", id, name ?? id, name === undefined ? id : `${id} ${name}`);
    }),
  };
}

/** The targets in which every word typed starts a word of class, subject, code or (shown) name; an empty query lists all. */
export function searchTargets(targets: readonly NoteListing[], query: string): NoteListing[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return targets.filter((t) => {
    const tokens = t.searchText.toLowerCase().split(/\s+/);
    return words.every((w) => tokens.some((token) => token.startsWith(w)));
  });
}

/** A new own note of the class of `general`: its file stands next to the general note. */
export function ownListing(general: NoteListing, title: string): NoteListing {
  const { className, year } = general.target;
  return {
    target: { kind: "own", key: title, className, year },
    title,
    path: general.path.replace(/[^/]+$/, `${safeFileName(title)}.md`),
    alternatives: [],
    searchText: `${className} ${title}`,
  };
}
