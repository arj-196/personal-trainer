import aliasesJson from './exercise-aliases.json';
import catalogJson from './exercise-catalog.json';
import imageReplacementsJson from './exercise-image-replacements.json';
import freeCatalogJson from './free-exercise-catalog.json';
import { exerciseImagePath } from './workout';

export type ExerciseReference = {
  slug: string;
  name: string;
  aliases: string[];
  summary: string;
  setup: string;
  cues: string[];
  imageUrl: string;
  sourceUrl: string;
  license: string;
};

export type ExerciseSearchResult = {
  name: string;
  aliases: string[];
  summary: string;
  cues: string[];
  hasImage: boolean;
  score: number;
};

type RawCatalogEntry = {
  slug: string;
  name: string;
  aliases: string[];
  summary: string;
  setup: string;
  cues: string[];
  image_url?: string;
  source_url: string;
  license?: string;
};

function toReference(entry: RawCatalogEntry): ExerciseReference {
  return {
    slug: entry.slug,
    name: entry.name,
    aliases: entry.aliases,
    summary: entry.summary,
    setup: entry.setup,
    cues: entry.cues,
    imageUrl: entry.image_url ?? '',
    sourceUrl: entry.source_url,
    license: entry.license ?? '',
  };
}

/** Working images for wger entries whose own is dead or too large to serve; null drops the entry. */
const IMAGE_REPLACEMENTS: Record<string, string | null> = imageReplacementsJson;

/** The wger catalog first, then the free-exercise-db entries it does not already name. */
const CATALOG: ExerciseReference[] = (() => {
  const primary = (catalogJson as RawCatalogEntry[])
    .map(toReference)
    .map((entry) => (entry.slug in IMAGE_REPLACEMENTS ? { ...entry, imageUrl: IMAGE_REPLACEMENTS[entry.slug] ?? '' } : entry))
    .filter((entry) => entry.imageUrl);
  const known = new Set(primary.flatMap((entry) => [entry.name, ...entry.aliases].map(exerciseNameKey)));
  const secondary = (freeCatalogJson as RawCatalogEntry[])
    .map(toReference)
    .filter((entry) => !known.has(exerciseNameKey(entry.name)));
  return [...primary, ...secondary];
})();

const REFERENCE_BY_ALIAS: Map<string, ExerciseReference> = (() => {
  const mapping = new Map<string, ExerciseReference>();
  for (const reference of CATALOG) {
    for (const alias of [reference.name, ...reference.aliases]) {
      mapping.set(normalizeExerciseName(alias), reference);
    }
  }
  return mapping;
})();

/** Second-chance lookup: names that differ only in punctuation or plurals, then curated aliases. */
const REFERENCE_BY_KEY: Map<string, ExerciseReference> = (() => {
  const mapping = new Map<string, ExerciseReference>();
  const add = (name: string, reference: ExerciseReference) => {
    const key = exerciseNameKey(name);
    if (!mapping.has(key)) {
      mapping.set(key, reference);
    }
  };
  for (const reference of CATALOG) {
    [reference.name, ...reference.aliases].forEach((name) => add(name, reference));
  }
  for (const [alias, target] of Object.entries(aliasesJson)) {
    const reference = REFERENCE_BY_ALIAS.get(normalizeExerciseName(target));
    if (reference) {
      add(alias, reference);
    }
  }
  return mapping;
})();

const REFERENCE_BY_SLUG = new Map(CATALOG.map((reference) => [reference.slug, reference]));

export const CATALOG_IMAGE_PREFIX = 'catalog-';

const MIN_SEARCH_SCORE = 0.35;

export function normalizeExerciseName(value: string): string {
  return value.trim().toLowerCase().replace(/_/g, ' ').split(/\s+/).filter(Boolean).join(' ');
}

/** Key that ignores case, punctuation, and plurals: "Pull-Ups" and "pull up" share one. */
export function exerciseNameKey(value: string): string {
  return normalizeForSearch(value.replace(/['’]/g, ''))
    .split(' ')
    .map((token) => (token.length > 2 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0, -1) : token))
    .join(' ');
}

function normalizeForSearch(value: string): string {
  return normalizeExerciseName(value)
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .join(' ');
}

function bigrams(value: string): string[] {
  const compact = value.replace(/ /g, '');
  const result: string[] = [];
  for (let index = 0; index < compact.length - 1; index += 1) {
    result.push(compact.slice(index, index + 2));
  }
  return result;
}

/** Dice coefficient over character bigrams: 1 for identical strings, 0 for no overlap. */
export function nameSimilarity(left: string, right: string): number {
  const a = normalizeForSearch(left);
  const b = normalizeForSearch(right);
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  const leftBigrams = bigrams(a);
  const rightBigrams = bigrams(b);
  if (leftBigrams.length === 0 || rightBigrams.length === 0) {
    return 0;
  }
  const counts = new Map<string, number>();
  for (const gram of leftBigrams) {
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  let overlap = 0;
  for (const gram of rightBigrams) {
    const remaining = counts.get(gram) ?? 0;
    if (remaining > 0) {
      overlap += 1;
      counts.set(gram, remaining - 1);
    }
  }
  return (2 * overlap) / (leftBigrams.length + rightBigrams.length);
}

function searchScore(query: string, alias: string): number {
  const normalizedQuery = normalizeForSearch(query);
  const normalizedAlias = normalizeForSearch(alias);
  if (!normalizedQuery || !normalizedAlias) {
    return 0;
  }
  if (normalizedQuery === normalizedAlias) {
    return 1;
  }
  const queryTokens = normalizedQuery.split(' ');
  const aliasTokens = new Set(normalizedAlias.split(' '));
  const containsAllTokens = queryTokens.every((token) => aliasTokens.has(token));
  const similarity = nameSimilarity(normalizedQuery, normalizedAlias);
  return containsAllTokens ? Math.max(0.9, similarity) : similarity;
}

/** Exact (case- and whitespace-insensitive) lookup by catalog name or alias. */
export function getExactExerciseReference(name: string): ExerciseReference | null {
  return REFERENCE_BY_ALIAS.get(normalizeExerciseName(name)) ?? null;
}

/** Lookup by name, ignoring punctuation and plurals, with curated aliases for common names. */
export function getExerciseReference(name: string): ExerciseReference | null {
  return getExactExerciseReference(name) ?? REFERENCE_BY_KEY.get(exerciseNameKey(name)) ?? null;
}

export function getExerciseReferenceBySlug(slug: string): ExerciseReference | null {
  return REFERENCE_BY_SLUG.get(slug) ?? null;
}

/** App path of the exercise's catalog image, or null when the catalog has none. */
export function catalogImagePath(name: string): string | null {
  const reference = getExerciseReference(name);
  return reference?.imageUrl ? exerciseImagePath(`${CATALOG_IMAGE_PREFIX}${reference.slug}`) : null;
}

export function allExerciseReferences(): readonly ExerciseReference[] {
  return CATALOG;
}

/** Rank catalog exercises against a free-text query, best match first. */
export function searchExercises(query: string, limit = 10): ExerciseSearchResult[] {
  const direct = getExerciseReference(query);
  const scored = CATALOG.map((reference) => {
    const score = reference === direct ? 1 : Math.max(...[reference.name, ...reference.aliases].map((alias) => searchScore(query, alias)));
    return { reference, score };
  })
    .filter((entry) => entry.score >= MIN_SEARCH_SCORE)
    .sort((left, right) => right.score - left.score || left.reference.name.localeCompare(right.reference.name));

  return scored.slice(0, Math.max(1, limit)).map(({ reference, score }) => ({
    name: reference.name,
    aliases: reference.aliases.filter((alias) => alias !== reference.name),
    summary: reference.summary,
    cues: reference.cues,
    hasImage: Boolean(reference.imageUrl),
    score: Math.round(score * 100) / 100,
  }));
}

/** Closest catalog names for an exercise that has no exact match. */
export function suggestExerciseNames(name: string, limit = 3): string[] {
  return searchExercises(name, limit).map((result) => result.name);
}
