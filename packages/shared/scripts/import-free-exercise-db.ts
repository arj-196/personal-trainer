/**
 * Rebuild src/free-exercise-catalog.json from github.com/yuhonas/free-exercise-db.
 *
 * Downloads the dataset at a pinned commit and converts it to the exercise catalog
 * format. Image URLs keep the commit, so upstream changes cannot swap an image.
 *
 *   npm run import-catalog -w @personal-trainer/shared -- --ref <commit-sha>
 */
import { writeFile } from 'node:fs/promises';

import { Command } from 'commander';

import { toCatalogEntries, type FreeExercise } from './free-exercise-db.ts';

const OUTPUT = new URL('../src/free-exercise-catalog.json', import.meta.url);

function log(level: 'info' | 'error', message: string, context: Record<string, unknown>): void {
  console[level](`[shared.import-catalog] ${message} ${JSON.stringify(context)}`);
}

const program = new Command()
  .name('import-free-exercise-db')
  .description('Rebuild the free-exercise-db part of the exercise catalog.')
  .requiredOption('--ref <sha>', 'free-exercise-db commit to import')
  .action(async ({ ref }: { ref: string }) => {
    const url = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${ref}/dist/exercises.json`;
    log('info', 'Downloading dataset', { url });
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Download failed with HTTP ${response.status}`);
    }
    const entries = toCatalogEntries((await response.json()) as FreeExercise[], ref);
    await writeFile(OUTPUT, `${JSON.stringify(entries, null, 1)}\n`);
    log('info', 'Wrote catalog', { entries: entries.length });
  });

program.parseAsync().catch((error: unknown) => {
  log('error', 'Import failed', { error: String(error) });
  process.exitCode = 1;
});
