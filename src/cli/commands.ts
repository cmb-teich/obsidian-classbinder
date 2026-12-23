import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildJsonReport,
  calculateCourse,
  explainStudent,
  messages,
  renderJsonReport,
  renderMarkdownReport,
  type CourseResult,
} from "../core/index.js";
import type { Command, Options } from "./arguments.js";
import { InputError } from "./input-error.js";
import type { LoadedInput } from "./load-input.js";

export interface Output {
  stdout(text: string): void;
}

const OUTPUT_ROOT = "out";
export const RESULT_FILES = { json: "result.json", markdown: "result.md" } as const;

/** A course ID becomes a single folder name, never a path. */
const folderName = (courseId: string) => courseId.replace(/[^A-Za-z0-9._-]/g, "_");

function calculate(options: Options, { run }: LoadedInput, result: CourseResult, output: Output): void {
  const folder = options.out ?? join(OUTPUT_ROOT, folderName(result.courseId));
  mkdirSync(folder, { recursive: true });
  const json = join(folder, RESULT_FILES.json);
  const markdown = join(folder, RESULT_FILES.markdown);
  writeFileSync(json, renderJsonReport(buildJsonReport(result, run.manualGrades ?? [])));
  writeFileSync(markdown, renderMarkdownReport(result));
  output.stdout(messages.cli.written(result.students.length, markdown, json));
}

function check(_options: Options, _input: LoadedInput, result: CourseResult, output: Output): void {
  output.stdout(messages.cli.checked(result.courseId, result.term, result.students.length));
}

function explain(options: Options, _input: LoadedInput, result: CourseResult, output: Output): void {
  const student = result.students.find((s) => s.studentId === options.studentId);
  if (!student) throw new InputError(messages.cli.unknownStudent(options.studentId!, result.courseId, result.term));
  const steps = explainStudent(student).map((step, i) => `${i + 1}. ${step}`);
  const hints = student.hints.map((h) => `- ${h.code}: ${h.message}`);
  output.stdout([messages.cli.explainTitle(student.studentId, result.courseId), ...steps, ...hints].join("\n") + "\n");
}

type Handler = (options: Options, input: LoadedInput, result: CourseResult, output: Output) => void;
const HANDLERS: Record<Command, Handler> = { calculate, check, explain };

/** Every command calculates first: errors stop the run before anything is written. */
export function runCommand(options: Options, input: LoadedInput, output: Output): void {
  HANDLERS[options.command](options, input, calculateCourse(input.run), output);
}
