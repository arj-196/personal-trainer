import { describe, expect, it } from 'vitest';

import aliases from './exercise-aliases.json';
import replacements from './exercise-image-replacements.json';
import {
  allExerciseReferences,
  catalogImagePath,
  exerciseNameKey,
  getExactExerciseReference,
  getExerciseReference,
  getExerciseReferenceBySlug,
  nameSimilarity,
  normalizeExerciseName,
  searchExercises,
  suggestExerciseNames,
} from './exercise-library';

describe('exercise catalog', () => {
  it('loads every catalog entry with an image', () => {
    const references = allExerciseReferences();
    expect(references.length).toBeGreaterThan(1000);
    expect(references.every((reference) => reference.imageUrl.startsWith('https://'))).toBe(true);
  });
});

describe('image replacements', () => {
  it('serves the replacement, or drops the entry when there is none', () => {
    for (const [slug, imageUrl] of Object.entries(replacements)) {
      expect(getExerciseReferenceBySlug(slug)?.imageUrl ?? null).toBe(imageUrl);
    }
  });

  it('falls back to a same-named entry with a working image', () => {
    expect(getExerciseReference('Leg Extension')?.slug).toBe('leg-extension-369');
    expect(getExerciseReference('Dumbbell Hip Thrust')?.slug).toBe('dumbbell-hip-thrust-1642');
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

  it('ignores punctuation and plurals', () => {
    expect(getExerciseReference('Pull Up')?.name).toBe('Pull-ups');
    expect(getExerciseReference('dead bugs')?.name).toBe('Dead Bug');
  });

  it.each(Object.entries(aliases))('resolves the alias %s to %s', (alias, target) => {
    expect(getExactExerciseReference(target)).not.toBeNull();
    expect(getExerciseReference(alias)?.name).toBe(target);
  });

  it('finds entries by slug and builds the app image path', () => {
    const reference = getExerciseReference('Dead Bug');
    expect(getExerciseReferenceBySlug(reference?.slug ?? '')).toBe(reference);
    expect(catalogImagePath('Dead Bug')).toBe('/api/exercise-images/catalog-fed-dead-bug');
    expect(catalogImagePath('Copenhagen Plank')).toBeNull();
  });

  it('returns null for unknown exercises', () => {
    expect(getExerciseReference('Underwater basket weaving')).toBeNull();
  });
});

describe('exerciseNameKey', () => {
  it('shares one key across case, punctuation, and plurals but keeps "press"', () => {
    expect(exerciseNameKey("Farmer's Walks")).toBe(exerciseNameKey('farmers walk'));
    expect(exerciseNameKey('Leg Press')).toBe('leg press');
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
