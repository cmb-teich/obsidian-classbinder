import { parseArgs } from "node:util";
import { messages } from "../core/index.js";
import { InputError } from "./input-error.js";

export const COMMANDS = ["calculate", "check", "explain"] as const;
export type Command = (typeof COMMANDS)[number];

/** Paths of the input files; optional ones may be missing. */
export interface InputPaths {
  settings: string;
  courses: string;
  entries: string;
  manualGrades?: string | undefined;
  previousGrades?: string | undefined;
  memberships?: string | undefined;
  gradeKeys: string;
}

export interface Options {
  command: Command;
  courseId: string;
  term?: string | undefined;
  studentId?: string | undefined;
  out?: string | undefined;
  data: string;
  /** Data store with one folder per course (docs/data-storage.md); replaces `data`. */
  store?: string | undefined;
  /** Paths given on the command line; the rest is taken from the data folder. */
  files: Partial<InputPaths>;
}

const text = { type: "string" } as const;
const OPTIONS = {
  data: text,
  store: text,
  settings: text,
  courses: text,
  entries: text,
  "manual-grades": text,
  "previous-grades": text,
  memberships: text,
  "grade-keys": text,
  course: text,
  term: text,
  student: text,
  out: text,
  help: { type: "boolean", short: "h" },
} as const;

const DEFAULT_DATA_FOLDER = ".";
/** A course ID names its folder in a store, so it must not contain path characters. */
export const FOLDER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*$/;

const isCommand = (value: string | undefined): value is Command => COMMANDS.includes(value as Command);

function parse(argv: string[]) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    throw new InputError(messages.cli.invalidArguments((error as Error).message));
  }
}

/** Returns null if only the help was asked for. */
export function parseArguments(argv: string[]): Options | null {
  const { values, positionals } = parse(argv);
  if (values.help || positionals.length === 0) return null;
  const [command, ...rest] = positionals;
  if (!isCommand(command) || rest.length > 0) throw new InputError(messages.cli.unknownCommand(positionals.join(" ")));
  if (!values.course) throw new InputError(messages.cli.missingOption("--course"));
  if (command === "explain" && !values.student) throw new InputError(messages.cli.missingOption("--student"));
  if (values.store !== undefined && values.data !== undefined) throw new InputError(messages.cli.storeAndData());
  if (values.store !== undefined && !FOLDER_NAME.test(values.course)) {
    throw new InputError(messages.cli.courseNotFolderName(values.course));
  }
  return {
    command,
    courseId: values.course,
    term: values.term,
    studentId: values.student,
    out: values.out,
    data: values.data ?? DEFAULT_DATA_FOLDER,
    store: values.store,
    files: {
      settings: values.settings,
      courses: values.courses,
      entries: values.entries,
      manualGrades: values["manual-grades"],
      previousGrades: values["previous-grades"],
      memberships: values.memberships,
      gradeKeys: values["grade-keys"],
    },
  };
}
