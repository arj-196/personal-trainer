import {
  buildRenderedPlan,
  type PlanAthleteContext,
  type StoredWorkoutPlan,
  type WorkoutPlanDraft,
} from '@personal-trainer/shared/plan-draft';

import { toIsoDate, todayIsoDate } from './dates';
import { getPool, query, queryOne } from './db';
import { createLogger } from './logger';

const logger = createLogger('app_web.server.plans');

export type PlanVersionSummary = {
  version: number;
  generatedOn: string;
  generatedBy: string;
  summary: string;
  isCurrent: boolean;
  dayCount: number;
};

export type PlanVersionRecord = PlanVersionSummary & { plan: StoredWorkoutPlan };

export type PublishedPlan = { id: string; version: number; generatedOn: string };

type PlanRow = {
  plan_version: number;
  generated_on: unknown;
  planner_backend: string;
  summary: string;
  is_current: boolean;
  day_count: number;
  raw_plan?: StoredWorkoutPlan;
};

function toSummary(row: PlanRow): PlanVersionSummary {
  return {
    version: Number(row.plan_version),
    generatedOn: toIsoDate(row.generated_on),
    generatedBy: row.planner_backend || 'manual',
    summary: row.summary,
    isCurrent: Boolean(row.is_current),
    dayCount: Number(row.day_count),
  };
}

const PLAN_COLUMNS = `
  wp.plan_version, wp.generated_on, wp.planner_backend, wp.summary, wp.is_current,
  COALESCE(jsonb_array_length(wp.raw_plan->'days'), 0) AS day_count
`;

export async function listPlanVersions(workspace: string): Promise<PlanVersionSummary[]> {
  const rows = await query<PlanRow>(
    `
    SELECT ${PLAN_COLUMNS}
    FROM workout_plans wp
    JOIN workspaces w ON w.id = wp.workspace_id
    WHERE w.slug = $1
    ORDER BY wp.plan_version DESC
    `,
    [workspace]
  );
  return rows.map(toSummary);
}

/** Read one plan version, or the current plan when `version` is omitted. */
export async function readPlanVersion(workspace: string, version?: number): Promise<PlanVersionRecord | null> {
  const row = await queryOne<PlanRow>(
    `
    SELECT ${PLAN_COLUMNS}, wp.raw_plan
    FROM workout_plans wp
    JOIN workspaces w ON w.id = wp.workspace_id
    WHERE w.slug = $1 AND ${version === undefined ? 'wp.is_current = TRUE' : 'wp.plan_version = $2'}
    `,
    version === undefined ? [workspace] : [workspace, version]
  );
  if (!row || !row.raw_plan) {
    return null;
  }
  return { ...toSummary(row), plan: row.raw_plan };
}

/**
 * Store a validated draft as the next plan version and make it current, in one transaction.
 * Earlier versions stay in the table so they can be read or re-published later.
 */
export async function publishPlan(
  workspace: string,
  draft: WorkoutPlanDraft,
  options: { generatedBy: string; athlete: PlanAthleteContext; generatedOn?: string }
): Promise<PublishedPlan> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const workspaceRow = await client.query<{ id: string }>('SELECT id FROM workspaces WHERE slug = $1 FOR UPDATE', [
      workspace,
    ]);
    const workspaceId = workspaceRow.rows[0]?.id;
    if (!workspaceId) {
      throw new Error(`Workspace '${workspace}' does not exist.`);
    }
    const versionRow = await client.query<{ next_version: number }>(
      'SELECT COALESCE(MAX(plan_version), 0) + 1 AS next_version FROM workout_plans WHERE workspace_id = $1',
      [workspaceId]
    );
    const version = Number(versionRow.rows[0].next_version);
    const stored: StoredWorkoutPlan = {
      ...draft,
      generated_on: options.generatedOn ?? todayIsoDate(),
      plan_version: version,
      planner_backend: options.generatedBy,
    };
    const rendered = buildRenderedPlan(stored, options.athlete);

    await client.query(
      'UPDATE workout_plans SET is_current = FALSE, updated_at = NOW() WHERE workspace_id = $1 AND is_current',
      [workspaceId]
    );
    const inserted = await client.query<{ id: string }>(
      `
      INSERT INTO workout_plans (
        workspace_id, plan_version, generated_on, planner_backend, summary, progression_note,
        next_checkin_prompt, coach_notes_focus, coach_notes_cautions, raw_plan, rendered_plan, is_current
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, TRUE)
      RETURNING id
      `,
      [
        workspaceId,
        version,
        stored.generated_on,
        stored.planner_backend,
        stored.summary,
        stored.progression_note,
        stored.next_checkin_prompt,
        JSON.stringify(stored.coach_notes_focus),
        JSON.stringify(stored.coach_notes_cautions),
        JSON.stringify(stored),
        JSON.stringify(rendered),
      ]
    );
    await client.query('COMMIT');
    logger.info('Published Workout Plan', { workspace, version, generatedBy: options.generatedBy });
    return { id: inserted.rows[0].id, version, generatedOn: stored.generated_on };
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Publishing Workout Plan failed', { workspace, error: String(error) });
    throw error;
  } finally {
    client.release();
  }
}
