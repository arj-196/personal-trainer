import { describe, expect, it } from 'vitest';

import { getDatabaseUrl, getProdDatabaseUrl, LOCAL_DATABASE_URL } from './config.ts';

describe('getDatabaseUrl', () => {
  it('uses DATABASE_URL and falls back to the Docker Compose database', () => {
    expect(getDatabaseUrl({ DATABASE_URL: ' postgres://x ' })).toBe('postgres://x');
    expect(getDatabaseUrl({})).toBe(LOCAL_DATABASE_URL);
  });
});

describe('getProdDatabaseUrl', () => {
  it('requires PRODUCTION_DATABASE_URL', () => {
    expect(getProdDatabaseUrl({ PRODUCTION_DATABASE_URL: 'postgres://prod' })).toBe('postgres://prod');
    expect(() => getProdDatabaseUrl({})).toThrow('PRODUCTION_DATABASE_URL is required');
  });
});
