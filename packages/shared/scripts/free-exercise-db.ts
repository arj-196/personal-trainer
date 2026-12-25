/** One entry of free-exercise-db's dist/exercises.json; only the fields the import reads. */
export type FreeExercise = { id: string; name: string; instructions: string[]; images: string[] };

const RAW_BASE_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db';
const MAX_CUES = 4;

function firstSentence(text: string): string {
  return text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
}

/** Convert free-exercise-db entries to the exercise catalog format, dropping entries without an image. */
export function toCatalogEntries(exercises: FreeExercise[], ref: string) {
  return exercises
    .filter((exercise) => exercise.images.length > 0)
    .map((exercise) => {
      // Image 0 is the start position and image 1 the working position, which shows the movement better.
      const image = exercise.images[1] ?? exercise.images[0];
      const cues = exercise.instructions.map((step) => step.trim()).filter(Boolean);
      return {
        slug: `fed-${exercise.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
        name: exercise.name.trim(),
        aliases: [] as string[],
        summary: firstSentence(cues[0] ?? ''),
        setup: '',
        cues: cues.slice(0, MAX_CUES),
        image_url: `${RAW_BASE_URL}/${ref}/exercises/${image.split('/').map(encodeURIComponent).join('/')}`,
        source_url: `https://github.com/yuhonas/free-exercise-db/blob/${ref}/exercises/${encodeURIComponent(exercise.id)}.json`,
        license: 'Unverified (see free-exercise-db README)',
      };
    });
}
