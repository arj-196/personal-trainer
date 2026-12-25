import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { buildSamplePlanDraft } from '@personal-trainer/shared/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * End-to-end check of the trainer MCP endpoint: a real MCP client talks to the
 * route handler in-process, and the tools read and write a real PostgreSQL
 * database. Requires INTEGRATION_DATABASE_URL pointing at a migrated database.
 */
const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
const API_KEY = 'integration-test-key';
const workspace = `mcp-it-${process.pid}`;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const generatedExercise = `Copenhagen Plank ${process.pid}`;

/** Stands in for the image hosts and OpenRouter; the database stays real. */
async function fakeFetch(input: string | URL | Request): Promise<Response> {
  if (String(input).startsWith('https://openrouter.ai/')) {
    const url = `data:image/png;base64,${PNG.toString('base64')}`;
    return Response.json({ choices: [{ message: { images: [{ image_url: { url } }] } }] });
  }
  return new Response(PNG);
}

type ToolPayload = Record<string, unknown>;

describe.skipIf(!databaseUrl)('trainer MCP endpoint against PostgreSQL', () => {
  let client: Client;
  let closeDatabase: () => Promise<void>;

  async function callTool(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; payload: ToolPayload }> {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text: string }>;
    return { isError: Boolean(result.isError), payload: JSON.parse(content[0].text) as ToolPayload };
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.POSTGRES_SSL = 'disable';
    process.env.TRAINER_MCP_KEY = API_KEY;
    process.env.OPENROUTER_API_KEY = 'test';
    vi.stubGlobal('fetch', fakeFetch);

    const { createWorkspace } = await import('../workspaces');
    const { getPool } = await import('../db');
    const { POST } = await import('../../../../app/api/mcp/route');
    closeDatabase = async () => {
      await getPool().query('DELETE FROM workspaces WHERE slug = $1', [workspace]);
      await getPool().query("DELETE FROM exercise_images WHERE exercise_name = $1 OR data = $2", [generatedExercise, PNG]);
      await getPool().end();
    };
    await createWorkspace(workspace);

    client = new Client({ name: 'integration-test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://localhost/api/mcp'), {
        requestInit: { headers: { Authorization: `Bearer ${API_KEY}` } },
        fetch: (input, init) => POST(new Request(input, init)),
      })
    );
  });

  afterAll(async () => {
    await client?.close();
    await closeDatabase?.();
    vi.unstubAllGlobals();
  });

  it('lists the trainer tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(['get_profile', 'save_check_in', 'validate_plan', 'publish_plan'])
    );
  });

  it('updates the profile and records a check-in', async () => {
    const profile = await callTool('update_profile', { workspace, goal: 'Strength', session_length_minutes: 25 });
    expect(profile.payload).toMatchObject({ goal: 'Strength', session_length_minutes: 25 });

    await callTool('save_check_in', {
      workspace,
      check_in_date: '2026-11-08',
      workouts_completed: 2,
      workouts_planned: 3,
      average_difficulty: 6,
      energy: 7,
      soreness: 4,
      struggles: ['Left knee ache on lunges'],
    });
    const checkIns = await callTool('list_check_ins', { workspace });
    expect(checkIns.payload).toMatchObject({
      total: 1,
      check_ins: [{ check_in_date: '2026-11-08', struggles: ['Left knee ache on lunges'] }],
    });
  });

  it('publishes versions that the app reads as the current plan', async () => {
    const first = await callTool('publish_plan', { workspace, plan: buildSamplePlanDraft() });
    const second = await callTool('publish_plan', {
      workspace,
      plan: { ...buildSamplePlanDraft(), summary: 'Second week.' },
      generated_by: 'claude (Arnold + Dr Mike approved)',
    });
    expect(first.payload).toMatchObject({ version: 1 });
    expect(second.payload).toMatchObject({ version: 2 });

    const current = await callTool('get_current_plan', { workspace });
    expect(current.payload).toMatchObject({ version: 2, is_current: true, plan: { summary: 'Second week.' } });
    const versions = await callTool('list_plans', { workspace });
    expect((versions.payload.versions as Array<{ is_current: boolean }>).map((version) => version.is_current)).toEqual([
      true,
      false,
    ]);

    const { readWorkoutPlan } = await import('../workspaces');
    const appPlan = await readWorkoutPlan(workspace);
    expect(appPlan?.summary).toBe('Second week.');
    expect(appPlan?.meta).toContainEqual({ label: 'Generated by', value: 'claude (Arnold + Dr Mike approved)' });
    expect(appPlan?.days[0].exercises[0].imageUrl).toMatch(/^\/api\/exercise-images\/catalog-/);
  });

  it('blocks a plan until its missing image is generated and approved, then serves it', async () => {
    const plan = buildSamplePlanDraft();
    plan.days[0].exercises[0].name = generatedExercise;

    const refused = await callTool('publish_plan', { workspace, plan });
    expect(refused.isError).toBe(true);
    expect(String(refused.payload.error)).toContain(generatedExercise);

    const draft = await callTool('generate_exercise_image', {
      name: generatedExercise,
      description: 'Side plank with the top leg resting on a bench.',
    });
    expect((await callTool('publish_plan', { workspace, plan })).isError).toBe(true);
    await callTool('approve_exercise_image', { image_id: draft.payload.image_id });
    expect((await callTool('publish_plan', { workspace, plan })).isError).toBe(false);

    const { readWorkoutPlan } = await import('../workspaces');
    const exercises = (await readWorkoutPlan(workspace))?.days[0].exercises ?? [];
    expect(exercises[0].imageUrl).toBe(`/api/exercise-images/${draft.payload.image_id}`);

    const { GET } = await import('../../../../app/api/exercise-images/[id]/route');
    for (const { imageUrl } of exercises) {
      const id = String(imageUrl).split('/').pop() ?? '';
      const response = await GET(new Request('http://localhost'), { params: Promise.resolve({ id }) });
      expect(response.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG);
    }
  });

  it('reports unknown workspaces as tool errors', async () => {
    const result = await callTool('get_profile', { workspace: 'no-such-workspace' });
    expect(result.isError).toBe(true);
    expect(String(result.payload.error)).toContain("Workspace 'no-such-workspace' not found");
  });

  it('rejects requests without the API key', async () => {
    const { POST } = await import('../../../../app/api/mcp/route');
    const response = await POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      })
    );
    expect(response.status).toBe(401);
  });
});
