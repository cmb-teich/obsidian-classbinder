import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { GradingError, messages } from "../core/index.js";
import { parseArguments } from "./arguments.js";
import { runCommand } from "./commands.js";
import { InputError } from "./input-error.js";
import { loadInput, type LoadedInput } from "./load-input.js";

/** 0 ok (also with hints), 1 input error, 2 internal error. */
export const EXIT = { ok: 0, input: 1, internal: 2 } as const;

export interface Io {
  stdout(text: string): void;
  stderr(text: string): void;
}

// Validation messages of zod in German, like every other message.
z.config(z.locales.de());

function describeError(error: unknown, fileOf: LoadedInput["fileOf"]): { code: number; message: string } {
  if (error instanceof InputError) return { code: EXIT.input, message: error.message };
  if (error instanceof GradingError) {
    const file = error.source === undefined ? undefined : fileOf[error.source];
    return { code: EXIT.input, message: messages.cli.gradingError(error.message, file) };
  }
  return { code: EXIT.internal, message: messages.cli.internalError(String(error)) };
}

export function run(argv: string[], io: Io): number {
  let fileOf: LoadedInput["fileOf"] = {};
  try {
    const options = parseArguments(argv);
    if (!options) {
      io.stdout(messages.cli.usage);
      return EXIT.ok;
    }
    const input = loadInput(options);
    fileOf = input.fileOf;
    runCommand(options, input, io);
    return EXIT.ok;
  } catch (error) {
    const { code, message } = describeError(error, fileOf);
    io.stderr(message + "\n");
    return code;
  }
}

const isEntryPoint = process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntryPoint) {
  process.exitCode = run(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}
