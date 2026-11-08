export const LOCAL_DATABASE_URL = 'postgresql://personal_trainer:personal_trainer@localhost:5432/personal_trainer';

export function getDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return env.DATABASE_URL?.trim() || LOCAL_DATABASE_URL;
}

export function getProdDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.PRODUCTION_DATABASE_URL?.trim();
  if (!value) {
    throw new Error('PRODUCTION_DATABASE_URL is required. Add it to packages/db/.env.local.');
  }
  return value;
}
