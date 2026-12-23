export type ErrorCode = "E00" | "E05" | "E06";

/** The kind of input an error comes from; the caller knows which file that is. */
export type InputSource =
  | "settings"
  | "courses"
  | "entries"
  | "manualGrades"
  | "previousGrades"
  | "memberships"
  | "gradeKeys";

/** Input error with its code (docs/schema.md). It stops the run, there is no partial result. */
export class GradingError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly source?: InputSource,
  ) {
    super(`${code}: ${message}`);
    this.name = "GradingError";
  }
}

export interface Hint {
  code: "W01" | "W02" | "W03" | "W04" | "W05" | "W06" | "W07" | "W08";
  message: string;
}

export const sortHints = (hints: Hint[]): Hint[] => [...hints].sort((a, b) => a.code.localeCompare(b.code));
