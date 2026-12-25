import { describe, expect, it } from 'vitest';

import { toCatalogEntries } from './free-exercise-db';

describe('toCatalogEntries', () => {
  it('uses the working-position image at the pinned commit and trims the cues', () => {
    const [entry] = toCatalogEntries(
      [
        {
          id: 'Dead_Bug',
          name: 'Dead Bug',
          instructions: ['Lie on your back. Arms up.', '2', '3', '4', '5'],
          images: ['Dead_Bug/0.jpg', 'Dead_Bug/1.jpg'],
        },
      ],
      'abc123'
    );
    expect(entry).toMatchObject({
      slug: 'fed-dead-bug',
      name: 'Dead Bug',
      summary: 'Lie on your back.',
      cues: ['Lie on your back. Arms up.', '2', '3', '4'],
      image_url: 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/abc123/exercises/Dead_Bug/1.jpg',
    });
  });

  it('falls back to a single image and drops entries without one', () => {
    const entries = toCatalogEntries(
      [
        { id: 'A', name: 'A', instructions: [], images: ['A/0.jpg'] },
        { id: 'B', name: 'B', instructions: [], images: [] },
      ],
      'main'
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].image_url).toMatch(/A\/0\.jpg$/);
  });
});
