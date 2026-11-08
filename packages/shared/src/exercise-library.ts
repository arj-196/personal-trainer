import catalogJson from './exercise-catalog.json';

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

const CATALOG: ExerciseReference[] = (catalogJson as RawCatalogEntry[]).map((entry) => ({
  slug: entry.slug,
  name: entry.name,
  aliases: entry.aliases,
  summary: entry.summary,
  setup: entry.setup,
  cues: entry.cues,
  imageUrl: entry.image_url ?? '',
  sourceUrl: entry.source_url,
  license: entry.license ?? '',
}));

const REFERENCE_BY_ALIAS: Map<string, ExerciseReference> = (() => {
  const mapping = new Map<string, ExerciseReference>();
  for (const reference of CATALOG) {
    for (const alias of [reference.name, ...reference.aliases]) {
      mapping.set(normalizeExerciseName(alias), reference);
    }
  }
  return mapping;
})();

const MIN_SEARCH_SCORE = 0.35;

export function normalizeExerciseName(value: string): string {
  return value.trim().toLowerCase().replace(/_/g, ' ').split(/\s+/).filter(Boolean).join(' ');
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
export function getExerciseReference(name: string): ExerciseReference | null {
  return REFERENCE_BY_ALIAS.get(normalizeExerciseName(name)) ?? null;
}

export function allExerciseReferences(): readonly ExerciseReference[] {
  return CATALOG;
}

/** Rank catalog exercises against a free-text query, best match first. */
export function searchExercises(query: string, limit = 10): ExerciseSearchResult[] {
  const scored = CATALOG.map((reference) => {
    const score = Math.max(...[reference.name, ...reference.aliases].map((alias) => searchScore(query, alias)));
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
