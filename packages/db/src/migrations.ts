import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createLogger } from './logger.ts';

const logger = createLogger('db.migrations');

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));

/** The subset of `pg.Client` the migration runner needs. */
export type SqlClient = {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

export type Migration = { filename: string; sql: string };

export async function readMigrations(directory: string = MIGRATIONS_DIR): Promise<Migration[]> {
  const filenames = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  if (filenames.length === 0) {
    throw new Error(`No SQL migrations found under ${directory}`);
  }
  return Promise.all(
    filenames.map(async (filename) => ({ filename, sql: await readFile(join(directory, filename), 'utf8') }))
  );
}

export function pendingMigrations(migrations: Migration[], applied: Iterable<string>): Migration[] {
  const appliedSet = new Set(applied);
  return migrations.filter((migration) => !appliedSet.has(migration.filename));
}

/**
 * Apply every migration not yet recorded in `schema_migrations`, each in its own transaction.
 * Returns the filenames applied in this run.
 */
export async function runMigrations(client: SqlClient, migrations: Migration[]): Promise<string[]> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  const pending = pendingMigrations(
    migrations,
    rows.map((row) => String(row.filename))
  );
  if (pending.length === 0) {
    logger.info('Database is up to date');
    return [];
  }

  const applied: string[] = [];
  for (const migration of pending) {
    logger.info('Applying migration', { filename: migration.filename });
    await client.query('BEGIN');
    try {
      await client.query(migration.sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [migration.filename]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Migration failed', { filename: migration.filename, error: String(error) });
      throw error;
    }
    applied.push(migration.filename);
  }
  logger.info('Migrations applied', { count: applied.length });
  return applied;
}
