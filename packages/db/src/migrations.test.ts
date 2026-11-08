import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR, pendingMigrations, readMigrations, runMigrations } from './migrations.ts';
import { createFakeClient } from './testing.ts';

describe('readMigrations', () => {
  it('reads only .sql files in filename order', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'migrations-'));
    await writeFile(join(directory, '0002_b.sql'), 'SELECT 2;');
    await writeFile(join(directory, '0001_a.sql'), 'SELECT 1;');
    await writeFile(join(directory, 'README.md'), 'ignore me');

    const migrations = await readMigrations(directory);

    expect(migrations).toEqual([
      { filename: '0001_a.sql', sql: 'SELECT 1;' },
      { filename: '0002_b.sql', sql: 'SELECT 2;' },
    ]);
  });

  it('fails when the directory has no migrations', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'migrations-empty-'));
    await expect(readMigrations(directory)).rejects.toThrow('No SQL migrations found');
  });

  it('ships the repository migrations, ending with the jobs table drop', async () => {
    const filenames = (await readMigrations(MIGRATIONS_DIR)).map((migration) => migration.filename);
    expect(filenames[0]).toBe('0001_init.sql');
    expect(filenames.at(-1)).toBe('0003_drop_workout_plan_generation_jobs.sql');
  });
});

describe('pendingMigrations', () => {
  it('skips migrations that were already applied', () => {
    const migrations = [
      { filename: '0001_a.sql', sql: '' },
      { filename: '0002_b.sql', sql: '' },
    ];
    expect(pendingMigrations(migrations, ['0001_a.sql'])).toEqual([migrations[1]]);
  });
});

describe('runMigrations', () => {
  const migrations = [
    { filename: '0001_a.sql', sql: 'CREATE TABLE a ();' },
    { filename: '0002_b.sql', sql: 'CREATE TABLE b ();' },
  ];

  it('applies pending migrations in transactions and records them', async () => {
    const client = createFakeClient((text) =>
      text.startsWith('SELECT filename') ? [{ filename: '0001_a.sql' }] : []
    );

    const applied = await runMigrations(client, migrations);

    expect(applied).toEqual(['0002_b.sql']);
    expect(client.queries.map((query) => query.text).slice(2)).toEqual([
      'BEGIN',
      'CREATE TABLE b ();',
      'INSERT INTO schema_migrations (filename) VALUES ($1)',
      'COMMIT',
    ]);
    expect(client.queries[0].text).toContain('CREATE TABLE IF NOT EXISTS schema_migrations');
  });

  it('does nothing when every migration is applied', async () => {
    const client = createFakeClient((text) =>
      text.startsWith('SELECT filename') ? migrations.map(({ filename }) => ({ filename })) : []
    );
    expect(await runMigrations(client, migrations)).toEqual([]);
    expect(client.queries).toHaveLength(2);
  });

  it('rolls back and stops at the first failing migration', async () => {
    const client = createFakeClient((text) => {
      if (text === 'CREATE TABLE a ();') {
        throw new Error('boom');
      }
      return [];
    });

    await expect(runMigrations(client, migrations)).rejects.toThrow('boom');

    const texts = client.queries.map((query) => query.text);
    expect(texts).toContain('ROLLBACK');
    expect(texts).not.toContain('CREATE TABLE b ();');
  });
});
