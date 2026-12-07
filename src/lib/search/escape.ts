/**
 * Neutralizes PostgREST `.or(...)` syntax characters (`,`, `(`, `)`, `*`)
 * and escapes SQL `ILIKE` wildcards (`%`, `_`, `\`) while preserving Unicode/Thai characters.
 */
export function escapePostgrestSearch(rawTerm: string): string {
  return rawTerm
    .trim()
    .slice(0, 120)
    .replace(/,/g, " ")
    .replace(/[()*"']/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/\s+/g, " ")
    .trim();
}
