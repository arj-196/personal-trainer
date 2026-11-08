/**
 * Format a Postgres DATE value as YYYY-MM-DD.
 *
 * node-postgres parses DATE columns into a Date at local midnight, so the local
 * calendar fields are the stored date. Strings are passed through trimmed to 10 chars.
 */
export function toIsoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value ?? '').slice(0, 10);
}

/** Today's date (UTC) as YYYY-MM-DD. */
export function todayIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
