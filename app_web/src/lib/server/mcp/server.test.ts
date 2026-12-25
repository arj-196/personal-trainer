import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';

import { callTrainerTool, hasValidApiKey, withApiKey } from './server';
import { ImageToolResult, TrainerToolError, type TrainerTool } from './tools';

vi.mock('../logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

function buildTool(run: TrainerTool['run']): TrainerTool {
  return { name: 'demo', title: 'Demo', description: 'Demo tool', inputSchema: z.object({}), annotations: {}, run };
}

describe('hasValidApiKey', () => {
  it('accepts only the exact bearer key', () => {
    expect(hasValidApiKey('Bearer secret-key', 'secret-key')).toBe(true);
    expect(hasValidApiKey('bearer secret-key', 'secret-key')).toBe(true);
    expect(hasValidApiKey('Bearer secret-kez', 'secret-key')).toBe(false);
    expect(hasValidApiKey('Bearer secret', 'secret-key')).toBe(false);
    expect(hasValidApiKey('secret-key', 'secret-key')).toBe(false);
    expect(hasValidApiKey(null, 'secret-key')).toBe(false);
  });

  it('never accepts an empty expected key', () => {
    expect(hasValidApiKey('Bearer ', '')).toBe(false);
  });
});

describe('withApiKey', () => {
  const inner = vi.fn(async () => new Response('ok'));

  it('passes authorized requests to the MCP handler', async () => {
    const handler = withApiKey(inner, () => 'secret-key');
    const response = await handler(new Request('http://x/api/mcp', { headers: { authorization: 'Bearer secret-key' } }));
    expect(await response.text()).toBe('ok');
  });

  it('answers 401 with a bearer challenge for a wrong key', async () => {
    const handler = withApiKey(inner, () => 'secret-key');
    const response = await handler(new Request('http://x/api/mcp', { headers: { authorization: 'Bearer nope' } }));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('Bearer');
    expect(inner).not.toHaveBeenCalled();
  });

  it('answers 500 when the server has no key configured', async () => {
    const handler = withApiKey(inner, () => undefined);
    const response = await handler(new Request('http://x/api/mcp'));
    expect(response.status).toBe(500);
    expect(inner).not.toHaveBeenCalled();
  });
});

describe('callTrainerTool', () => {
  it('returns tool output as JSON text', async () => {
    const result = await callTrainerTool(buildTool(async () => ({ hello: 'world' })), {});
    expect(result).toEqual({ content: [{ type: 'text', text: JSON.stringify({ hello: 'world' }, null, 2) }] });
  });

  it('adds the picture to image results unless it is too large to inline', async () => {
    const call = (size: number) =>
      callTrainerTool(
        buildTool(async () => new ImageToolResult({ id: 'ai-1' }, { data: Buffer.alloc(size), contentType: 'image/png' })),
        {}
      );
    expect((await call(3)).content).toEqual([
      expect.objectContaining({ type: 'text' }),
      { type: 'image', data: 'AAAA', mimeType: 'image/png' },
    ]);
    expect((await call(3 * 1024 * 1024)).content).toHaveLength(1);
  });

  it('turns expected and unexpected failures into isError results', async () => {
    const rejected = await callTrainerTool(
      buildTool(async () => {
        throw new TrainerToolError('Workspace not found');
      }),
      {}
    );
    const crashed = await callTrainerTool(
      buildTool(async () => {
        throw new Error('connection reset');
      }),
      {}
    );
    expect(rejected).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Workspace not found') }] });
    expect(crashed).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('connection reset') }] });
  });
});
