import type { WorkoutPlan } from '@personal-trainer/shared/workout';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { query, queryOne } from './db';
import { findUnavailableCatalogImages, readExerciseImage, withExerciseImages } from './exercise-images';

vi.mock('./logger', () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) }));
vi.mock('./db', () => ({ query: vi.fn(async () => []), queryOne: vi.fn(async () => null) }));

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const DEAD_BUG_ID = 'catalog-fed-dead-bug';
const fetchMock = vi.fn();

function buildPlan(...names: string[]): WorkoutPlan {
  return {
    days: [{ heading: 'Day 1', exercises: names.map((name) => ({ name, imageUrl: null })) }],
  } as unknown as WorkoutPlan;
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.unstubAllGlobals());

describe('readExerciseImage', () => {
  it('serves the stored copy without downloading', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ content_type: 'image/jpeg', data: JPEG });
    expect(await readExerciseImage(DEAD_BUG_ID)).toEqual({ contentType: 'image/jpeg', data: JPEG });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads and stores a catalog image on first use', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JPEG));
    expect(await readExerciseImage(DEAD_BUG_ID)).toEqual({ contentType: 'image/jpeg', data: JPEG });
    expect(fetchMock.mock.calls[0][0]).toContain('Dead_Bug/1.jpg');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO exercise_images'), expect.arrayContaining([DEAD_BUG_ID, JPEG]));
  });

  it('never downloads for ids outside the catalog', async () => {
    expect(await readExerciseImage('ai-unknown')).toBeNull();
    expect(await readExerciseImage('catalog-https://evil.test')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns null and stores nothing when the source is dead or not an image', async () => {
    fetchMock.mockResolvedValueOnce(new Response('gone', { status: 404 }));
    expect(await readExerciseImage(DEAD_BUG_ID)).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response('<html>'));
    expect(await readExerciseImage(DEAD_BUG_ID)).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
});

describe('findUnavailableCatalogImages', () => {
  it('returns only the names whose image cannot be fetched', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('Dead_Bug') ? new Response(JPEG) : new Response('', { status: 500 })
    );
    expect(await findUnavailableCatalogImages(['Dead Bug', 'Ab wheel', 'Unknown move'])).toEqual(['Ab wheel', 'Unknown move']);
  });
});

describe('withExerciseImages', () => {
  it('prefers approved generated images, then the catalog, else none', async () => {
    vi.mocked(query).mockResolvedValueOnce([{ id: 'ai-1', name: 'Copenhagen Plank' }]);
    const plan = await withExerciseImages(buildPlan('copenhagen planks', 'Dead Bug', 'Mystery move'));
    expect(plan.days[0].exercises.map((exercise) => exercise.imageUrl)).toEqual([
      '/api/exercise-images/ai-1',
      `/api/exercise-images/${DEAD_BUG_ID}`,
      null,
    ]);
  });

  it('still shows the plan when the image table cannot be read', async () => {
    vi.mocked(query).mockRejectedValueOnce(new Error('relation does not exist'));
    const plan = await withExerciseImages(buildPlan('Dead Bug'));
    expect(plan.days[0].exercises[0].imageUrl).toBe(`/api/exercise-images/${DEAD_BUG_ID}`);
  });
});
