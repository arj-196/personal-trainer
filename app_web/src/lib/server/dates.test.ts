import { describe, expect, it } from 'vitest';

import { toIsoDate, todayIsoDate } from './dates';

describe('toIsoDate', () => {
  it('formats node-postgres DATE values from their local calendar fields', () => {
    expect(toIsoDate(new Date(2026, 10, 8))).toBe('2026-11-08');
  });

  it('passes strings through as YYYY-MM-DD', () => {
    expect(toIsoDate('2026-11-08')).toBe('2026-11-08');
    expect(toIsoDate('2026-11-08T10:00:00Z')).toBe('2026-11-08');
  });
});

describe('todayIsoDate', () => {
  it('uses the UTC date', () => {
    expect(todayIsoDate(new Date('2026-11-08T23:30:00Z'))).toBe('2026-11-08');
  });
});
