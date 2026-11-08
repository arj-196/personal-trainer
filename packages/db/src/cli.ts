/**
 * Personal Trainer database CLI.
 *
 * Applies the SQL migrations in packages/db/migrations and copies trainer data
 * between the local and production databases. Reads DATABASE_URL (defaults to the
 * Docker Compose Postgres) and PRODUCTION_DATABASE_URL from packages/db/.env.local.
 *
 *   npm run cli -w @personal-trainer/db -- migrate [--prod]
 *   npm run cli -w @personal-trainer/db -- sync pull-prod
 *   npm run cli -w @personal-trainer/db -- sync push-prod
 */
import { Command } from 'commander';
import pg from 'pg';

import { getDatabaseUrl, getProdDatabaseUrl } from './config.ts';
import { createLogger } from './logger.ts';
import { readMigrations, runMigrations } from './migrations.ts';
import { syncTables } from './sync.ts';

const logger = createLogger('db.cli');
const DATE_OID = 1082;

/** Keep DATE columns as 'YYYY-MM-DD' strings so copying rows never shifts them across time zones. */
function createClient(connectionString: string): pg.Client {
  return new pg.Client({
    connectionString,
    types: {
      getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
        oid === DATE_OID ? (value: string) => value : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
    },
  });
}

async function withClient<T>(connectionString: string, action: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = createClient(connectionString);
  await client.connect();
  try {
    return await action(client);
  } finally {
    await client.end();
  }
}

async function sync(sourceUrl: string, targetUrl: string): Promise<void> {
  await withClient(sourceUrl, (source) => withClient(targetUrl, (target) => syncTables(source, target)));
}

const program = new Command().name('personal-trainer-db').description('Personal Trainer database tools.');

program
  .command('migrate')
  .description('Apply pending SQL migrations.')
  .option('--prod', 'Target PRODUCTION_DATABASE_URL instead of DATABASE_URL.')
  .action(async (options: { prod?: boolean }) => {
    const url = options.prod ? getProdDatabaseUrl() : getDatabaseUrl();
    logger.info('Running migrations', { target: options.prod ? 'production' : 'local' });
    const migrations = await readMigrations();
    await withClient(url, (client) => runMigrations(client, migrations));
  });

const syncCommand = program.command('sync').description('Copy trainer tables between databases.');

syncCommand
  .command('pull-prod')
  .description('Replace local trainer data with production data.')
  .action(async () => {
    logger.info('Pulling production data into the local database');
    await sync(getProdDatabaseUrl(), getDatabaseUrl());
  });

syncCommand
  .command('push-prod')
  .description('Replace production trainer data with local data.')
  .action(async () => {
    logger.warn('Pushing local data into the production database');
    await sync(getDatabaseUrl(), getProdDatabaseUrl());
  });

program.parseAsync().catch((error: unknown) => {
  logger.error('Command failed', { error: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
});
