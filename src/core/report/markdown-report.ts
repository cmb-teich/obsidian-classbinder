import type { CourseResult, CourseStudentResult } from "../course/calculate-course.js";
import type { Hint } from "../errors.js";
import { messages } from "../messages.js";
import { explainStudent } from "./explain-student.js";
import { formatDecimalString, formatFraction } from "./format.js";

const text = messages.report;

/** A pipe would end the table cell. */
const cell = (value: string) => value.replace(/\|/g, "\\|");
const row = (cells: string[]) => `| ${cells.map(cell).join(" | ")} |`;
const orEmpty = (value: string | number | null) => (value === null ? text.empty : String(value));

/** Categories of all students in profile order, first appearance wins. */
function columnsOf(students: CourseStudentResult[]): { id: string; name: string }[] {
  const columns = new Map<string, string>();
  for (const s of students) for (const c of s.profile.categories) if (!columns.has(c.id)) columns.set(c.id, c.name);
  return [...columns].map(([id, name]) => ({ id, name }));
}

function categoryCell(student: CourseStudentResult, categoryId: string): string {
  const result = student.categories.find((c) => c.categoryId === categoryId);
  if (!result?.value) return text.empty;
  return result.isManual ? text.manualMark(result.value.toString()) : formatFraction(result.value);
}

function previousTermCell({ previousTerm }: CourseStudentResult): string {
  if (!previousTerm) return text.empty;
  return previousTerm.path === "included" ? String(previousTerm.grade) : text.notCounted(previousTerm.grade);
}

const hintCodes = (hints: Hint[]) => (hints.length === 0 ? text.empty : [...new Set(hints.map((h) => h.code))].join(", "));

function table(students: CourseStudentResult[]): string[] {
  const columns = columnsOf(students);
  const header = [text.studentId, ...columns.map((c) => c.name), ...text.resultColumns];
  const lines = students.map((s) =>
    row([
      s.studentId,
      ...columns.map((c) => categoryCell(s, c.id)),
      previousTermCell(s),
      s.total ? formatFraction(s.total) : text.empty,
      s.decimalGrade ? formatDecimalString(s.decimalGrade) : text.empty,
      orEmpty(s.suggestedGrade),
      orEmpty(s.manualGrade),
      orEmpty(s.finalGrade),
      hintCodes(s.hints),
    ]),
  );
  return [row(header), row(header.map(() => "---")), ...lines];
}

function legend(students: CourseStudentResult[]): string[] {
  const hasManual = students.some((s) => s.categories.some((c) => c.isManual && c.value));
  const hasSkipped = students.some((s) => s.previousTerm?.path === "excluded");
  const notes = [...(hasManual ? [text.manualLegend] : []), ...(hasSkipped ? [text.notCountedLegend] : [])];
  return notes.length === 0 ? [] : ["", ...notes];
}

const hintLines = (hints: Hint[]) => hints.map((h) => `- ${h.code}: ${h.message}`);

function runHints(hints: Hint[]): string[] {
  return hints.length === 0 ? [] : ["", `## ${text.runHints}`, "", ...hintLines(hints)];
}

function derivation(student: CourseStudentResult): string[] {
  const steps = explainStudent(student).map((step, i) => `${i + 1}. ${step}`);
  const hints = student.hints.length === 0 ? [] : ["", ...hintLines(student.hints)];
  return ["", `### ${student.studentId}`, "", ...steps, ...hints];
}

/** result.md, readable list with derivation. Reasons of manual grades never appear here. */
export function renderMarkdownReport(result: CourseResult): string {
  const { students } = result;
  const lines = [
    `# ${text.title(result.courseId, result.term)}`,
    "",
    ...table(students),
    ...legend(students),
    ...runHints(result.hints),
    "",
    `## ${text.derivation}`,
    ...students.flatMap(derivation),
  ];
  return lines.join("\n") + "\n";
}
