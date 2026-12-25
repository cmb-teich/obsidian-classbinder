/**
 * Runs one check per row of a large table inside a single test: every row is checked, and a failure names the rows
 * that differ (with the first line of what went wrong), instead of hundreds of single tests.
 */
export function checkAll<T>(rows: readonly T[], name: (row: T) => string, check: (row: T) => void): string[] {
  const failures: string[] = [];
  for (const row of rows) {
    try {
      check(row);
    } catch (error) {
      failures.push(`${name(row)}: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]}`);
    }
  }
  return failures;
}
