import { randomUUID, timingSafeEqual } from 'node:crypto';

import type { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'mcp-handler';

import {
  approveExerciseImage,
  draftExerciseImage,
  findUnavailableCatalogImages,
  listGeneratedImages,
} from '../exercise-images';
import { createLogger } from '../logger';
import { listPlanVersions, publishPlan, readPlanVersion } from '../plans';
import { listCheckIns, listWorkspaces, readAthleteProfile, saveAthleteProfile, upsertCheckIn } from '../workspaces';
import { createTrainerTools, ImageToolResult, TrainerToolError, type TrainerData, type TrainerTool } from './tools';

const logger = createLogger('app_web.mcp.server');

export const TRAINER_MCP_INSTRUCTIONS = `Personal Trainer data for coaching sessions. Each Workspace is one athlete with an Athlete Profile, dated Check-ins, and numbered Workout Plan versions; the phone app shows the current plan and runs workouts from it.
Read the profile, recent check-ins, and current plan before coaching. Run validate_plan on every draft, and call publish_plan only after the athlete approves that exact plan. Every exercise needs an image before a plan can be published.`;

const postgresTrainerData: TrainerData = {
  listWorkspaces,
  readAthleteProfile,
  saveAthleteProfile,
  listCheckIns,
  upsertCheckIn,
  listPlanVersions,
  readPlanVersion,
  publishPlan,
  listGeneratedImages,
  findUnavailableCatalogImages,
  draftExerciseImage,
  approveExerciseImage,
  newId: randomUUID,
};

function textResult(payload: unknown, isError = false) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

/** Inline images above this size would push the JSON response past Vercel's 4.5 MB limit. */
const MAX_INLINE_IMAGE_BYTES = 2.5 * 1024 * 1024;

function toolResult(result: unknown) {
  if (!(result instanceof ImageToolResult)) {
    return textResult(result);
  }
  const { payload, image } = result;
  const text = textResult(payload);
  if (image.data.length > MAX_INLINE_IMAGE_BYTES) {
    return text;
  }
  return {
    content: [
      ...text.content,
      { type: 'image' as const, data: image.data.toString('base64'), mimeType: image.contentType },
    ],
  };
}

/** Run a tool and turn its outcome into an MCP tool result; failures become isError results. */
export async function callTrainerTool(tool: TrainerTool, args: unknown) {
  try {
    const result = await tool.run(args as never);
    logger.info('Tool call succeeded', { tool: tool.name });
    return toolResult(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof TrainerToolError) {
      logger.warn('Tool call rejected', { tool: tool.name, message });
    } else {
      logger.error('Tool call failed', { tool: tool.name, message });
    }
    return textResult({ error: message }, true);
  }
}

export function registerTrainerTools(server: McpServer, tools: TrainerTool[]): void {
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: tool.annotations,
      },
      (args: unknown) => callTrainerTool(tool, args)
    );
  }
}

/** Constant-time check of an `Authorization: Bearer <key>` header. */
export function hasValidApiKey(authorization: string | null, expectedKey: string): boolean {
  const presented = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? '';
  const expected = Buffer.from(expectedKey);
  const actual = Buffer.from(presented);
  return expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Guard an MCP handler with the TRAINER_MCP_KEY bearer key. */
export function withApiKey(
  handler: (request: Request) => Promise<Response>,
  getExpectedKey: () => string | undefined = () => process.env.TRAINER_MCP_KEY
): (request: Request) => Promise<Response> {
  return async (request) => {
    const expectedKey = getExpectedKey()?.trim();
    if (!expectedKey) {
      logger.error('TRAINER_MCP_KEY is not configured');
      return Response.json({ error: 'TRAINER_MCP_KEY is not configured.' }, { status: 500 });
    }
    if (!hasValidApiKey(request.headers.get('authorization'), expectedKey)) {
      logger.warn('Rejected MCP request with a missing or wrong API key');
      return Response.json(
        { error: 'Invalid trainer MCP API key.' },
        { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="personal-trainer"' } }
      );
    }
    return handler(request);
  };
}

export function createTrainerMcpHandler(data: TrainerData = postgresTrainerData) {
  const tools = createTrainerTools(data);
  return withApiKey(
    createMcpHandler((server) => registerTrainerTools(server, tools), {
      serverInfo: { name: 'personal-trainer', version: '1.0.0' },
      instructions: TRAINER_MCP_INSTRUCTIONS,
    })
  );
}
