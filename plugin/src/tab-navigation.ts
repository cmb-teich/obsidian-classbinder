/** Keyboard navigation of a tab bar (WAI-ARIA tabs pattern), without any DOM. */
/** The tab a key moves to; null for keys the pattern does not use. Arrow keys wrap around. */
export function nextTab(ids: readonly string[], current: string, key: string): string | null {
  const at = ids.indexOf(current);
  if (at < 0) return null;
  if (key === "ArrowRight") return ids[(at + 1) % ids.length]!;
  if (key === "ArrowLeft") return ids[(at - 1 + ids.length) % ids.length]!;
  if (key === "Home") return ids[0]!;
  if (key === "End") return ids[ids.length - 1]!;
  return null;
}
