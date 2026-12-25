import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR, readMigrations, runMigrations } from './migrations.ts';

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;

describe.skipIf(!databaseUrl)('runMigrations against PostgreSQL', () => {
  const client = new pg.Client({ connectionString: databaseUrl });
  const schema = `migrations_test_${process.pid}`;

  beforeAll(async () => {
    await client.connect();
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}, public`);
  });

  afterAll(async () => {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.end();
  });

  it('applies every migration once and leaves no generation jobs table', async () => {
    const migrations = await readMigrations(MIGRATIONS_DIR);

    const firstRun = await runMigrations(client, migrations);
    const secondRun = await runMigrations(client, migrations);

    expect(firstRun).toEqual(migrations.map((migration) => migration.filename));
    expect(secondRun).toEqual([]);
    const { rows } = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name`,
      [schema]
    );
    const tables = rows.map((row) => row.table_name);
    expect(tables).toEqual(expect.arrayContaining(['workspaces', 'workout_plans', 'exercise_images', 'schema_migrations']));
    expect(tables).not.toContain('workout_plan_generation_jobs');
  });
});
