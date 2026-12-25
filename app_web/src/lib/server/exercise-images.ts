import { randomUUID } from 'node:crypto';

import {
  CATALOG_IMAGE_PREFIX,
  catalogImagePath,
  exerciseNameKey,
  getExerciseReference,
  getExerciseReferenceBySlug,
  type ExerciseReference,
} from '@personal-trainer/shared/exercise-library';
import { exerciseImagePath, GENERATED_IMAGE_PREFIX, type WorkoutPlan } from '@personal-trainer/shared/workout';

import { query, queryOne } from './db';
import { requireImageType } from './image-format';
import { generatePicture } from './image-generator';
import { createLogger } from './logger';

const logger = createLogger('app_web.server.exercise-images');
const DOWNLOAD_TIMEOUT_MS = 15_000;

export type ExerciseImage = { contentType: string; data: Buffer };
export type GeneratedImage = { id: string; name: string };
export type GeneratedImageDraft = GeneratedImage & ExerciseImage;

async function readStoredImage(id: string): Promise<ExerciseImage | null> {
  const row = await queryOne<{ content_type: string; data: Buffer }>(
    'SELECT content_type, data FROM exercise_images WHERE id = $1',
    [id]
  );
  return row ? { contentType: row.content_type, data: row.data } : null;
}

/** Download a catalog image and keep our own copy, so the source going away cannot break it. */
async function storeCatalogImage(id: string, reference: ExerciseReference): Promise<ExerciseImage> {
  const response = await fetch(reference.imageUrl, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`Image source answered HTTP ${response.status}.`);
  }
  const data = Buffer.from(await response.arrayBuffer());
  const contentType = requireImageType(data);
  await query(
    `
    INSERT INTO exercise_images (id, exercise_name, name_key, source, status, content_type, data, origin, approved_at)
    VALUES ($1, $2, $3, 'catalog', 'approved', $4, $5, $6, NOW())
    ON CONFLICT (id) DO NOTHING
    `,
    [id, reference.name, exerciseNameKey(reference.name), contentType, data, reference.imageUrl]
  );
  logger.info('Stored catalog image', { id, bytes: data.length });
  return { contentType, data };
}

/** Read an image by id. A catalog image is copied into the database the first time it is needed. */
export async function readExerciseImage(id: string): Promise<ExerciseImage | null> {
  const stored = await readStoredImage(id);
  if (stored) {
    return stored;
  }
  const reference = id.startsWith(CATALOG_IMAGE_PREFIX)
    ? getExerciseReferenceBySlug(id.slice(CATALOG_IMAGE_PREFIX.length))
    : null;
  if (!reference?.imageUrl) {
    return null;
  }
  try {
    return await storeCatalogImage(id, reference);
  } catch (error) {
    logger.error('Copying catalog image failed', { id, url: reference.imageUrl, error: String(error) });
    return null;
  }
}

/** Approved generated images, newest per exercise. */
export async function listGeneratedImages(): Promise<GeneratedImage[]> {
  return query<GeneratedImage>(
    `
    SELECT DISTINCT ON (name_key) id, exercise_name AS name
    FROM exercise_images
    WHERE source = 'generated' AND status = 'approved'
    ORDER BY name_key, approved_at DESC
    `
  );
}

/** Make sure the catalog image of every exercise is stored; returns the names whose image is unavailable. */
export async function findUnavailableCatalogImages(names: string[]): Promise<string[]> {
  const available = await Promise.all(
    names.map(async (name) => {
      const reference = getExerciseReference(name);
      if (!reference) {
        return false;
      }
      const id = `${CATALOG_IMAGE_PREFIX}${reference.slug}`;
      const stored = await queryOne('SELECT 1 AS found FROM exercise_images WHERE id = $1', [id]);
      return Boolean(stored) || Boolean(await readExerciseImage(id));
    })
  );
  return names.filter((_, index) => !available[index]);
}

/** Generate an image and store it as a draft; the app ignores it until it is approved. */
export async function draftExerciseImage(name: string, description: string): Promise<GeneratedImageDraft> {
  const picture = await generatePicture(name, description);
  const id = `${GENERATED_IMAGE_PREFIX}${randomUUID()}`;
  await query(
    `
    INSERT INTO exercise_images (id, exercise_name, name_key, source, status, content_type, data, origin)
    VALUES ($1, $2, $3, 'generated', 'draft', $4, $5, $6)
    `,
    [id, name, exerciseNameKey(name), picture.contentType, picture.data, picture.model]
  );
  logger.info('Stored image draft', { id, name, bytes: picture.data.length });
  return { id, name, contentType: picture.contentType, data: picture.data };
}

/** Approve a generated draft; it becomes the image for its exercise everywhere. */
export async function approveExerciseImage(id: string): Promise<GeneratedImage | null> {
  const image = await queryOne<GeneratedImage>(
    `
    UPDATE exercise_images SET status = 'approved', approved_at = NOW()
    WHERE id = $1 AND source = 'generated'
    RETURNING id, exercise_name AS name
    `,
    [id]
  );
  if (image) {
    logger.info('Approved exercise image', image);
  }
  return image;
}

/**
 * Point every exercise at its current image: an approved generated one first, then the catalog's.
 * Resolving on read lets plans published earlier pick up images added since.
 */
export async function withExerciseImages(plan: WorkoutPlan): Promise<WorkoutPlan> {
  let generated = new Map<string, string>();
  try {
    generated = new Map((await listGeneratedImages()).map((image) => [exerciseNameKey(image.name), image.id]));
  } catch (error) {
    logger.error('Reading generated images failed; using catalog images only', { error: String(error) });
  }
  return {
    ...plan,
    days: plan.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) => {
        const generatedId = generated.get(exerciseNameKey(exercise.name));
        return {
          ...exercise,
          imageUrl: generatedId ? exerciseImagePath(generatedId) : catalogImagePath(exercise.name) ?? exercise.imageUrl,
        };
      }),
    })),
  };
}
