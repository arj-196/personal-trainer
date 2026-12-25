/** Largest image the app stores; Vercel functions cannot return more than 4.5 MB. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** Detect the image type from its leading bytes; null when it is not a supported raster image. */
export function detectImageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  const head = data.toString('latin1', 0, 12);
  if (head.startsWith('GIF8')) return 'image/gif';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'image/webp';
  if (/^ftypavi[fs]$/.test(head.slice(4))) return 'image/avif';
  return null;
}

/** Return the image's type, or throw when it is empty, too large, or not an image. */
export function requireImageType(data: Buffer): string {
  if (data.length > MAX_IMAGE_BYTES) {
    throw new Error(`Image is ${data.length} bytes; the limit is ${MAX_IMAGE_BYTES}.`);
  }
  const contentType = detectImageType(data);
  if (!contentType) {
    throw new Error('Response is not a supported image.');
  }
  return contentType;
}
