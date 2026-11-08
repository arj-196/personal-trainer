import type { SqlClient } from './migrations.ts';

export type RecordedQuery = { text: string; values?: unknown[] };

/** In-memory SqlClient that records queries and answers from a handler. */
export function createFakeClient(
  respond: (text: string, values?: unknown[]) => Record<string, unknown>[] = () => []
): SqlClient & { queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];
  return {
    queries,
    async query(text: string, values?: unknown[]) {
      queries.push({ text: text.trim(), values });
      return { rows: respond(text.trim(), values) };
    },
  };
}
