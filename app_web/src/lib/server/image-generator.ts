import { requireImageType } from './image-format';
import { createLogger } from './logger';

const logger = createLogger('app_web.server.image-generator');

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'google/gemini-3.1-flash-image-preview';
const TIMEOUT_MS = 90_000;

export class ImageGenerationError extends Error {}

export type GeneratedPicture = { data: Buffer; contentType: string; model: string };

export function buildImagePrompt(name: string, description: string): string {
  return [
    `Instructional fitness illustration of the exercise "${name}".`,
    `Movement: ${description}`,
    'Show one anonymous adult in plain gym clothes at the working position, with anatomically correct joints and safe form.',
    'Side or three-quarter view, whole body and all equipment in frame, plain light background.',
    'No text, labels, arrows, logos, or extra limbs.',
  ].join('\n');
}

/** Draw an exercise with the configured OpenRouter image model. */
export async function generatePicture(name: string, description: string): Promise<GeneratedPicture> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new ImageGenerationError('Image generation is off: OPENROUTER_API_KEY is not configured on the web app.');
  }
  const model = process.env.EXERCISE_IMAGE_MODEL?.trim() || DEFAULT_MODEL;
  logger.info('Generating exercise image', { name, model });

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      modalities: ['image', 'text'],
      image_config: { aspect_ratio: '4:3' },
      messages: [{ role: 'user', content: buildImagePrompt(name, description) }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    logger.error('Image model request failed', { model, status: response.status, detail });
    throw new ImageGenerationError(`Image model request failed with HTTP ${response.status}: ${detail}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { images?: Array<{ image_url?: { url?: string } }> } }>;
  };
  const url = payload.choices?.[0]?.message?.images?.[0]?.image_url?.url ?? '';
  const base64 = url.match(/^data:image\/[\w.+-]+;base64,(.+)$/)?.[1];
  if (!base64) {
    throw new ImageGenerationError(`Model ${model} returned no image. Try again or reword the description.`);
  }
  const data = Buffer.from(base64, 'base64');
  return { data, contentType: requireImageType(data), model };
}
