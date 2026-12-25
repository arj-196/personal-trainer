import { describe, expect, it } from 'vitest';

import { detectImageType, MAX_IMAGE_BYTES, requireImageType } from './image-format';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

describe('detectImageType', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
    ['image/gif', Buffer.from('GIF89a......')],
    ['image/webp', Buffer.from('RIFF1234WEBPVP8 ')],
    ['image/avif', Buffer.from('\0\0\0 ftypavif')],
    [null, Buffer.from('<svg onload="x">')],
    [null, Buffer.alloc(0)],
  ])('detects %s', (expected, data) => {
    expect(detectImageType(data)).toBe(expected);
  });
});

describe('requireImageType', () => {
  it('rejects non-images and oversized images', () => {
    expect(requireImageType(PNG)).toBe('image/png');
    expect(() => requireImageType(Buffer.from('<html>'))).toThrow('not a supported image');
    expect(() => requireImageType(Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES)]))).toThrow('limit');
  });
});
