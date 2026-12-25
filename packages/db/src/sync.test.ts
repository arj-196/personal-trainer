import { describe, expect, it } from 'vitest';

import { adaptValue, buildInsertStatement, syncTables } from './sync.ts';
import { createFakeClient } from './testing.ts';

describe('adaptValue', () => {
  it('serializes JSON values and leaves scalars, dates, and bytes alone', () => {
    const date = new Date('2026-11-08T00:00:00Z');
    expect(adaptValue(['a'])).toBe('["a"]');
    expect(adaptValue({ a: 1 })).toBe('{"a":1}');
    const bytes = Buffer.from([1, 2]);
    expect(adaptValue(date)).toBe(date);
    expect(adaptValue(bytes)).toBe(bytes);
    expect(adaptValue('2026-11-08')).toBe('2026-11-08');
    expect(adaptValue(null)).toBeNull();
  });
});

describe('buildInsertStatement', () => {
  it('quotes identifiers and numbers placeholders', () => {
    expect(buildInsertStatement('check_ins', ['id', 'wins'])).toBe(
      'INSERT INTO "check_ins" ("id", "wins") VALUES ($1, $2)'
    );
  });
});

describe('syncTables', () => {
  it('replaces target rows in one transaction, deleting children first', async () => {
    const source = createFakeClient((text) =>
      text === 'SELECT * FROM "parents"' ? [{ id: 'p1', notes: ['x'] }] : [{ id: 'c1', parent_id: 'p1' }]
    );
    const target = createFakeClient();

    const counts = await syncTables(source, target, ['parents', 'children']);

    expect(counts).toEqual({ parents: 1, children: 1 });
    expect(target.queries).toEqual([
      { text: 'BEGIN', values: undefined },
      { text: 'DELETE FROM "children"', values: undefined },
      { text: 'DELETE FROM "parents"', values: undefined },
      { text: 'INSERT INTO "parents" ("id", "notes") VALUES ($1, $2)', values: ['p1', '["x"]'] },
      { text: 'INSERT INTO "children" ("id", "parent_id") VALUES ($1, $2)', values: ['c1', 'p1'] },
      { text: 'COMMIT', values: undefined },
    ]);
  });

  it('rolls back the target when an insert fails', async () => {
    const source = createFakeClient(() => [{ id: 'p1' }]);
    const target = createFakeClient((text) => {
      if (text.startsWith('INSERT')) {
        throw new Error('duplicate key');
      }
      return [];
    });

    await expect(syncTables(source, target, ['parents'])).rejects.toThrow('duplicate key');
    expect(target.queries.at(-1)?.text).toBe('ROLLBACK');
  });
});
