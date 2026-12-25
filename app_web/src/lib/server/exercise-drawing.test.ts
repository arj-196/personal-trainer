import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { MAX_DRAWING_LENGTH, sanitizeDrawing } from './exercise-drawing';

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">${body}</svg>`;

describe('sanitizeDrawing', () => {
  it('accepts the example drawing from the coaching skill and drops its comments', () => {
    const example = readFileSync(
      new URL('../../../../.claude/skills/trainer-new-plan/example-drawing.svg', import.meta.url),
      'utf8'
    );
    const drawing = sanitizeDrawing(example);
    expect(drawing).toContain('<path');
    expect(drawing).not.toContain('<!--');
  });

  it.each([
    ['scripts', '<script>alert(1)</script>'],
    ['event handlers', '<rect onload="alert(1)"/>'],
    ['unquoted attributes', '<rect onload=alert(1) />'],
    ['links', '<a href="https://evil.test"><rect/></a>'],
    ['embedded images', '<image href="https://evil.test/x.png"/>'],
    ['foreign content', '<foreignObject><rect/></foreignObject>'],
    ['styles', '<rect style="fill:red"/>'],
    ['external paint', '<rect fill="url(https://evil.test)"/>'],
    ['entities', '<rect fill="&x;"/>'],
    ['declarations', '<!DOCTYPE svg><rect/>'],
    ['CDATA', '<![CDATA[x]]><rect/>'],
    ['tags rebuilt by comment removal', '<scr<!-- -->ipt></script>'],
    ['text', '<g>hello</g>'],
    ['unclosed elements', '<g><rect/>'],
    ['crossed elements', '<g><path></g></path>'],
    ['a second root', '<rect/></svg><svg><rect/>'],
    ['repeated attributes', '<rect x="1" x="2"/>'],
    ['empty drawings', '<g></g>'],
  ])('refuses %s', (_label, body) => {
    expect(() => sanitizeDrawing(wrap(body))).toThrow();
  });

  it('refuses other roots and oversized drawings', () => {
    expect(() => sanitizeDrawing('<svg onload="x"><rect/></svg>')).toThrow('must start with');
    expect(() => sanitizeDrawing(wrap('<rect/>'.repeat(MAX_DRAWING_LENGTH / 7)))).toThrow('limit');
  });
});
