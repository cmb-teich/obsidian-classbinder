/**
 * Before version 1.0 the shipped grade keys had school-specific IDs. Stores written then still name them,
 * in the settings, in single entries and in own copies of a shipped key; they are read with the new IDs.
 * Files change only when the plugin writes them anyway.
 */
const FORMER_KEY_IDS: Readonly<Record<string, string>> = {
  "cmb-a": "anlage-a",
  "cmb-b-c": "anlage-b-c",
  "cmb-d-q": "anlage-d-q",
};

const renamed = (value: unknown) => (typeof value === "string" ? (FORMER_KEY_IDS[value] ?? value) : value);

/** `isGradeKey`: the data is a grade key file, whose own `id` is a key ID too. */
export function upgradeKeyIds(data: unknown, isGradeKey: boolean): unknown {
  if (Array.isArray(data)) return data.map((item) => upgradeKeyIds(item, false));
  if (data === null || typeof data !== "object") return data;
  return Object.fromEntries(
    Object.entries(data as Record<string, unknown>).map(([key, value]) => {
      if (key === "gradeKeyId" || (key === "id" && isGradeKey)) return [key, renamed(value)];
      if (key === "trackGradeKeys" && value !== null && typeof value === "object") {
        return [key, Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([track, id]) => [track, renamed(id)]))];
      }
      return [key, upgradeKeyIds(value, false)];
    }),
  );
}
