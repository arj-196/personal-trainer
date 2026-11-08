import { describe, expect, it } from 'vitest';

import {
  allExerciseReferences,
  getExerciseReference,
  nameSimilarity,
  normalizeExerciseName,
  searchExercises,
  suggestExerciseNames,
} from './exercise-library';

describe('exercise catalog', () => {
  it('loads every catalog entry with an image', () => {
    const references = allExerciseReferences();
    expect(references.length).toBeGreaterThan(200);
    expect(references.every((reference) => reference.imageUrl.startsWith('https://'))).toBe(true);
  });
});

describe('normalizeExerciseName', () => {
  it('lowercases, collapses whitespace, and replaces underscores', () => {
    expect(normalizeExerciseName('  Barbell_Squat   Deep ')).toBe('barbell squat deep');
  });
});

describe('getExerciseReference', () => {
  it('matches catalog names regardless of case and spacing', () => {
    expect(getExerciseReference('  ab   WHEEL ')?.name).toBe('Ab wheel');
  });

  it('returns null for unknown exercises', () => {
    expect(getExerciseReference('Underwater basket weaving')).toBeNull();
  });
});

describe('nameSimilarity', () => {
  it('scores identical names as 1 and unrelated names low', () => {
    expect(nameSimilarity('Barbell Squat', 'barbell squat')).toBe(1);
    expect(nameSimilarity('Barbell Squat', 'Ab wheel')).toBeLessThan(0.3);
  });
});

describe('searchExercises', () => {
  it('ranks exact names first and reports image availability', () => {
    const [first] = searchExercises('ab wheel');
    expect(first).toMatchObject({ name: 'Ab wheel', hasImage: true, score: 1 });
  });

  it('matches every query token inside longer names', () => {
    const names = searchExercises('squat', 20).map((result) => result.name.toLowerCase());
    expect(names.length).toBeGreaterThan(1);
    expect(names.every((name) => name.includes('squat'))).toBe(true);
  });

  it('respects the limit and returns nothing for blank queries', () => {
    expect(searchExercises('curl', 2)).toHaveLength(2);
    expect(searchExercises('   ')).toEqual([]);
  });
});

describe('suggestExerciseNames', () => {
  it('suggests close catalog names for a misspelled exercise', () => {
    expect(suggestExerciseNames('Barbel Squatt')).toContain('Barbell Squat');
  });
});
