import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { generatePicture } from './image-generator';

vi.mock('./logger', () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) }));

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const fetchMock = vi.fn();

function reply(url?: string) {
  return Response.json({ choices: [{ message: { images: url ? [{ image_url: { url } }] : [] } }] });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('OPENROUTER_API_KEY', 'key');
  vi.stubEnv('EXERCISE_IMAGE_MODEL', 'test/model');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('generatePicture', () => {
  it('asks the configured model for an image and decodes it', async () => {
    fetchMock.mockResolvedValueOnce(reply(`data:image/png;base64,${PNG.toString('base64')}`));

    const picture = await generatePicture('Copenhagen Plank', 'Side plank, top leg on a bench.');

    expect(picture).toEqual({ data: PNG, contentType: 'image/png', model: 'test/model' });
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(init.headers.Authorization).toBe('Bearer key');
    expect(body).toMatchObject({ model: 'test/model', modalities: ['image', 'text'] });
    expect(body.messages[0].content).toContain('Copenhagen Plank');
  });

  it('explains a missing key without calling the model', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    await expect(generatePicture('X', 'Y')).rejects.toThrow('OPENROUTER_API_KEY is not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports HTTP errors and replies without an image', async () => {
    fetchMock.mockResolvedValueOnce(new Response('no credits', { status: 402 }));
    await expect(generatePicture('X', 'Y')).rejects.toThrow('HTTP 402: no credits');
    fetchMock.mockResolvedValueOnce(reply());
    await expect(generatePicture('X', 'Y')).rejects.toThrow('returned no image');
  });
});
