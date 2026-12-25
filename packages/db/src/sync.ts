import { createLogger } from './logger.ts';
import type { SqlClient } from './migrations.ts';

const logger = createLogger('db.sync');

/** Trainer tables copied between databases, parents first. */
export const TRAINER_SYNC_TABLES = ['workspaces', 'athlete_profiles', 'check_ins', 'workout_plans', 'exercise_images'] as const;

type Row = Record<string, unknown>;

function quoteIdentifier(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** JSONB values come back from pg as objects or arrays; send them back as JSON text. BYTEA buffers pass through. */
export function adaptValue(value: unknown): unknown {
  if (value !== null && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    return JSON.stringify(value);
  }
  return value;
}

export function buildInsertStatement(table: string, columns: string[]): string {
  const columnList = columns.map(quoteIdentifier).join(', ');
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  return `INSERT INTO ${quoteIdentifier(table)} (${columnList}) VALUES (${placeholders})`;
}

/**
 * Replace the target's trainer tables with a snapshot of the source, in one transaction.
 * Children are deleted before parents and parents inserted before children.
 */
export async function syncTables(
  source: SqlClient,
  target: SqlClient,
  tables: readonly string[] = TRAINER_SYNC_TABLES
): Promise<Record<string, number>> {
  const snapshot = new Map<string, Row[]>();
  for (const table of tables) {
    const { rows } = await source.query(`SELECT * FROM ${quoteIdentifier(table)}`);
    snapshot.set(table, rows);
  }

  const counts: Record<string, number> = {};
  await target.query('BEGIN');
  try {
    for (const table of [...tables].reverse()) {
      await target.query(`DELETE FROM ${quoteIdentifier(table)}`);
    }
    for (const table of tables) {
      const rows = snapshot.get(table) ?? [];
      for (const row of rows) {
        const columns = Object.keys(row);
        await target.query(
          buildInsertStatement(table, columns),
          columns.map((column) => adaptValue(row[column]))
        );
      }
      counts[table] = rows.length;
      logger.info('Synchronized table', { table, rows: rows.length });
    }
    await target.query('COMMIT');
  } catch (error) {
    await target.query('ROLLBACK');
    logger.error('Sync failed; target left unchanged', { error: String(error) });
    throw error;
  }
  return counts;
}
