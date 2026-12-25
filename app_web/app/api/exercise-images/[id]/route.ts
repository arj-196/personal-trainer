import { readExerciseImage } from '@/lib/server/exercise-images';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const image = await readExerciseImage((await context.params).id);
  if (!image) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(new Uint8Array(image.data), {
    headers: {
      'Content-Type': image.contentType,
      'X-Content-Type-Options': 'nosniff',
      // Drawings are SVG; opened directly, they must not be able to run or load anything.
      'Content-Security-Policy': "default-src 'none'; sandbox",
      // An id always serves the same picture; private because the app is behind a login.
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}
