/** Largest drawing accepted, in characters. */
export const MAX_DRAWING_LENGTH = 50_000;

export class DrawingError extends Error {}

const SHAPES = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const ATTRIBUTES = new Set([
  'd', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points', 'transform',
  'fill', 'fill-opacity', 'fill-rule', 'opacity',
  'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-dasharray',
]);
const ROOT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">';

function requireSafeAttributes(tag: string, source: string): void {
  const seen = new Set<string>();
  const rest = source.replace(/\s+([a-z][a-z0-9-]*)="([^"<>&]*)"/g, (_match, name: string, value: string) => {
    if (!ATTRIBUTES.has(name)) {
      throw new DrawingError(`Attribute '${name}' on <${tag}> is not allowed.`);
    }
    if (seen.has(name)) {
      throw new DrawingError(`Attribute '${name}' is repeated on <${tag}>.`);
    }
    if (/url\s*\(|[\\:]/i.test(value)) {
      throw new DrawingError(`Attribute '${name}' on <${tag}> must not reference anything.`);
    }
    seen.add(name);
    return '';
  });
  if (rest.trim()) {
    throw new DrawingError(`<${tag}> has malformed attributes near: ${rest.trim().slice(0, 40)}`);
  }
}

/**
 * Accept an SVG made only of plain shapes and return it without comments.
 * Everything not on the allowlist is refused, so a stored drawing can hold no
 * scripts, styles, text, links, or external references.
 */
export function sanitizeDrawing(input: string): string {
  if (input.length > MAX_DRAWING_LENGTH) {
    throw new DrawingError(`Drawing is ${input.length} characters; the limit is ${MAX_DRAWING_LENGTH}.`);
  }
  const svg = input.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!svg.startsWith(ROOT) || !svg.endsWith('</svg>')) {
    throw new DrawingError(`Drawing must start with ${ROOT} and end with </svg>.`);
  }

  const body = svg.slice(ROOT.length, -'</svg>'.length);
  const open: string[] = [];
  let shapes = 0;
  const rest = body.replace(/<(\/?)([a-zA-Z]+)([^<>]*?)(\/?)>/g, (match, closing: string, tag: string, attributes: string, selfClosing: string) => {
    if (!SHAPES.has(tag)) {
      throw new DrawingError(`Element <${tag}> is not allowed. Use only: ${[...SHAPES].join(', ')}.`);
    }
    if (closing) {
      if (attributes.trim() || selfClosing || open.pop() !== tag) {
        throw new DrawingError(`Unexpected ${match}.`);
      }
      return '';
    }
    requireSafeAttributes(tag, attributes);
    if (!selfClosing) {
      open.push(tag);
    }
    shapes += tag === 'g' ? 0 : 1;
    return '';
  });
  if (rest.trim()) {
    throw new DrawingError(`Drawing has unexpected content near: ${rest.trim().slice(0, 40)}`);
  }
  if (open.length > 0) {
    throw new DrawingError(`<${open[open.length - 1]}> is not closed.`);
  }
  if (shapes === 0) {
    throw new DrawingError('Drawing has no shapes.');
  }
  return svg;
}
