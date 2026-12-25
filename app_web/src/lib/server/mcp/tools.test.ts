import { buildSamplePlanDraft } from '@personal-trainer/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { DrawingError } from '../exercise-drawing';
import type { PlanVersionRecord } from '../plans';
import type { AthleteProfileRecord, CheckInRecord } from '../workspaces';
import { createTrainerTools, TrainerToolError, type TrainerData, type TrainerTool } from './tools';

vi.mock('../logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

function buildProfile(overrides: Partial<AthleteProfileRecord> = {}): AthleteProfileRecord {
  return {
    workspaceSlug: 'arjun',
    name: 'Arjun',
    age: 35,
    sex: 'male',
    heightCm: 180,
    weightKg: 80,
    goal: 'Strength',
    experienceLevel: 'intermediate',
    trainingDays: 2,
    sessionLengthMinutes: 25,
    equipment: ['barbell'],
    limitations: [],
    preferredFocus: [],
    cardioPreference: 'walk',
    notes: [],
    ...overrides,
  };
}

function buildCheckIn(date: string): CheckInRecord {
  return {
    id: `id-${date}`,
    checkInDate: date,
    workoutsCompleted: 2,
    workoutsPlanned: 3,
    averageDifficulty: 6,
    energy: 7,
    soreness: 4,
    bodyWeightKg: 80,
    wins: ['Hit squat PR'],
    struggles: [],
    notes: [],
  };
}

function buildPlanRecord(version: number, isCurrent: boolean): PlanVersionRecord {
  return {
    version,
    generatedOn: '2026-11-01',
    generatedBy: 'claude',
    summary: `Plan ${version}`,
    isCurrent,
    dayCount: 2,
    plan: { ...buildSamplePlanDraft(), generated_on: '2026-11-01', plan_version: version, planner_backend: 'claude' },
  };
}

function createFakeData(profile: AthleteProfileRecord | null = buildProfile()) {
  const plans = [buildPlanRecord(2, true), buildPlanRecord(1, false)];
  const data = {
    listWorkspaces: vi.fn(async () => (profile ? [profile.workspaceSlug] : [])),
    readAthleteProfile: vi.fn(async (workspace: string) => (profile?.workspaceSlug === workspace ? profile : null)),
    saveAthleteProfile: vi.fn(async () => undefined),
    listCheckIns: vi.fn(async () => [buildCheckIn('2026-11-07'), buildCheckIn('2026-10-31')]),
    upsertCheckIn: vi.fn(async () => undefined),
    listPlanVersions: vi.fn(async () => plans.map(({ plan: _plan, ...summary }) => summary)),
    readPlanVersion: vi.fn(async (_workspace: string, version?: number) =>
      version === undefined ? plans.find((plan) => plan.isCurrent) ?? null : plans.find((plan) => plan.version === version) ?? null
    ),
    publishPlan: vi.fn(async () => ({ id: 'plan-3', version: 3, generatedOn: '2026-11-08' })),
    listGeneratedImages: vi.fn(async (): Promise<Array<{ id: string; name: string }>> => []),
    findUnavailableCatalogImages: vi.fn(async (): Promise<string[]> => []),
    draftExerciseDrawing: vi.fn(async (name: string) => ({ id: 'ai-1', name })),
    approveExerciseImage: vi.fn(async (id: string) => (id === 'ai-1' ? { id, name: 'Copenhagen Plank' } : null)),
    newId: vi.fn(() => 'new-id'),
  } satisfies TrainerData;
  return data;
}

function getTool(tools: TrainerTool[], name: string): TrainerTool {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) {
    throw new Error(`missing tool ${name}`);
  }
  return tool;
}

async function run(data: TrainerData, name: string, args: Record<string, unknown>) {
  const tool = getTool(createTrainerTools(data), name);
  return tool.run(tool.inputSchema.parse(args));
}

describe('createTrainerTools', () => {
  it('exposes the thirteen trainer tools with read-only hints on reads', () => {
    const tools = createTrainerTools(createFakeData());
    expect(tools.map((tool) => tool.name)).toEqual([
      'list_workspaces',
      'get_profile',
      'update_profile',
      'list_check_ins',
      'save_check_in',
      'get_current_plan',
      'list_plans',
      'get_plan',
      'search_exercises',
      'save_exercise_drawing',
      'approve_exercise_image',
      'validate_plan',
      'publish_plan',
    ]);
    expect(getTool(tools, 'get_profile').annotations.readOnlyHint).toBe(true);
    expect(getTool(tools, 'publish_plan').annotations.readOnlyHint).toBe(false);
  });

  it('rejects an unknown workspace and lists the known ones', async () => {
    await expect(run(createFakeData(), 'get_profile', { workspace: 'ghost' })).rejects.toThrow(
      new TrainerToolError("Workspace 'ghost' not found. Known workspaces: arjun.")
    );
  });
});

describe('profile tools', () => {
  it('returns the profile in snake_case', async () => {
    const result = await run(createFakeData(), 'get_profile', { workspace: 'arjun' });
    expect(result).toMatchObject({ workspace: 'arjun', session_length_minutes: 25, experience_level: 'intermediate' });
  });

  it('updates only the fields sent and can clear nullable ones', async () => {
    const data = createFakeData();

    const result = await run(data, 'update_profile', { workspace: 'arjun', goal: 'Hypertrophy', weight_kg: null });

    expect(result).toMatchObject({ goal: 'Hypertrophy', weight_kg: null, age: 35, equipment: ['barbell'] });
    expect(data.saveAthleteProfile).toHaveBeenCalledWith(
      'arjun',
      expect.objectContaining({ goal: 'Hypertrophy', weightKg: null, age: 35 })
    );
  });
});

describe('check-in tools', () => {
  it('returns the newest check-ins up to the limit with the total', async () => {
    const result = (await run(createFakeData(), 'list_check_ins', { workspace: 'arjun', limit: 1 })) as {
      total: number;
      check_ins: Array<{ check_in_date: string }>;
    };
    expect(result.total).toBe(2);
    expect(result.check_ins).toEqual([expect.objectContaining({ check_in_date: '2026-11-07', wins: ['Hit squat PR'] })]);
  });

  it('saves a check-in with defaults for optional lists', async () => {
    const data = createFakeData();

    await run(data, 'save_check_in', {
      workspace: 'arjun',
      check_in_date: '2026-11-08',
      workouts_completed: 3,
      workouts_planned: 3,
      average_difficulty: 7,
      energy: 8,
      soreness: 3,
    });

    expect(data.upsertCheckIn).toHaveBeenCalledWith('arjun', {
      id: 'new-id',
      checkInDate: '2026-11-08',
      workoutsCompleted: 3,
      workoutsPlanned: 3,
      averageDifficulty: 7,
      energy: 8,
      soreness: 3,
      bodyWeightKg: null,
      wins: [],
      struggles: [],
      notes: [],
    });
  });

  it('rejects ratings outside 1-10 at the schema', () => {
    const tool = getTool(createTrainerTools(createFakeData()), 'save_check_in');
    const parsed = tool.inputSchema.safeParse({
      workspace: 'arjun',
      check_in_date: '2026-11-08',
      workouts_completed: 3,
      workouts_planned: 3,
      average_difficulty: 11,
      energy: 8,
      soreness: 3,
    });
    expect(parsed.success).toBe(false);
  });
});

describe('plan read tools', () => {
  it('returns the current plan in the publish shape', async () => {
    const result = (await run(createFakeData(), 'get_current_plan', { workspace: 'arjun' })) as Record<string, unknown>;
    expect(result).toMatchObject({ version: 2, is_current: true, generated_by: 'claude' });
    expect(result.plan).toEqual(buildSamplePlanDraft());
  });

  it('returns plan: null when the workspace has no plan', async () => {
    const data = createFakeData();
    data.readPlanVersion.mockResolvedValueOnce(null);
    expect(await run(data, 'get_current_plan', { workspace: 'arjun' })).toEqual({ plan: null });
  });

  it('lists versions and reads a specific one', async () => {
    const data = createFakeData();
    const list = (await run(data, 'list_plans', { workspace: 'arjun' })) as { versions: Array<{ version: number }> };
    expect(list.versions.map((version) => version.version)).toEqual([2, 1]);
    expect(await run(data, 'get_plan', { workspace: 'arjun', version: 1 })).toMatchObject({ version: 1, is_current: false });
    await expect(run(data, 'get_plan', { workspace: 'arjun', version: 9 })).rejects.toThrow('no plan version 9');
  });
});

describe('search_exercises', () => {
  it('returns catalog matches', async () => {
    const result = (await run(createFakeData(), 'search_exercises', { query: 'ab wheel' })) as {
      results: Array<{ name: string }>;
    };
    expect(result.results[0].name).toBe('Ab wheel');
  });
});

describe('exercise image tools', () => {
  it('saves a drawing as a draft with a preview link', async () => {
    const data = createFakeData();
    const result = await run(data, 'save_exercise_drawing', { name: ' Copenhagen Plank ', svg: '<svg/>' });
    expect(data.draftExerciseDrawing).toHaveBeenCalledWith('Copenhagen Plank', '<svg/>');
    expect(result).toMatchObject({
      image_id: 'ai-1',
      status: 'draft',
      preview_url: expect.stringMatching(/^http.*\/api\/exercise-images\/ai-1$/),
    });
    expect(data.approveExerciseImage).not.toHaveBeenCalled();
  });

  it('explains why a drawing was refused', async () => {
    const data = createFakeData();
    data.draftExerciseDrawing.mockRejectedValueOnce(new DrawingError('Element <script> is not allowed.'));
    await expect(run(data, 'save_exercise_drawing', { name: 'X', svg: '<svg/>' })).rejects.toThrow(
      new TrainerToolError('Drawing was not saved: Element <script> is not allowed.')
    );
  });

  it('approves a draft and rejects unknown ids', async () => {
    expect(await run(createFakeData(), 'approve_exercise_image', { image_id: 'ai-1' })).toMatchObject({ status: 'approved' });
    await expect(run(createFakeData(), 'approve_exercise_image', { image_id: 'nope' })).rejects.toThrow(TrainerToolError);
  });

  it('lists approved drawings in search results', async () => {
    const data = createFakeData();
    data.listGeneratedImages.mockResolvedValueOnce([{ id: 'ai-1', name: 'Copenhagen Plank' }]);
    const result = await run(data, 'search_exercises', { query: 'copenhagen planks' });
    expect(result).toMatchObject({ results: [{ name: 'Copenhagen Plank', drawn_by_claude: true }, expect.anything()] });
  });
});

describe('validate_plan', () => {
  it('reports missing images and the catalog entry each exercise shows', async () => {
    const draft = buildSamplePlanDraft();
    draft.days[0].exercises[0].name = 'Copenhagen Plank';
    draft.days[0].exercises[1].name = 'Bulgarian Split Squat';
    const result = await run(createFakeData(), 'validate_plan', { plan: draft });
    expect(result).toMatchObject({
      valid: true,
      publishable: false,
      missing_images: [{ exercise: 'Copenhagen Plank' }],
      catalog_images: [
        { exercise: 'Bulgarian Split Squat', shows: 'Bulgarian split squats left' },
        { exercise: 'Alternating bicep curls' },
      ],
    });
  });

  it('returns the normalized plan, day minutes, and session-length warnings for the athlete', async () => {
    const draft = buildSamplePlanDraft();
    draft.days[0].exercises[0].name = 'barbell squat';

    const result = (await run(createFakeData(buildProfile({ sessionLengthMinutes: 90 })), 'validate_plan', {
      workspace: 'arjun',
      plan: draft,
    })) as { valid: boolean; warnings: string[]; day_minutes: unknown[]; plan: { days: Array<{ exercises: Array<{ name: string }> }> } };

    expect(result.valid).toBe(true);
    expect(result.plan.days[0].exercises[0].name).toBe('Barbell Squat');
    expect(result.day_minutes).toEqual([
      { day_label: 'Day 1', estimated_minutes: expect.any(Number) },
      { day_label: 'Day 2', estimated_minutes: 19 },
    ]);
    expect(result.warnings).toHaveLength(2);
  });

  it('validates without a workspace', async () => {
    const result = await run(createFakeData(), 'validate_plan', { plan: buildSamplePlanDraft() });
    expect(result).toMatchObject({ valid: true, warnings: [] });
  });
});

describe('publish_plan', () => {
  function draftWith(name: string) {
    const draft = buildSamplePlanDraft();
    draft.days[0].exercises[0].name = name;
    return draft;
  }

  it('refuses a plan with an exercise that has no image', async () => {
    const data = createFakeData();
    await expect(
      run(data, 'publish_plan', { workspace: 'arjun', plan: draftWith('Copenhagen Plank') })
    ).rejects.toThrow("Nothing was published; these exercises have no usable image:\n- 'Copenhagen Plank'");
    expect(data.publishPlan).not.toHaveBeenCalled();
  });

  it('refuses a plan whose catalog image cannot be fetched', async () => {
    const data = createFakeData();
    data.findUnavailableCatalogImages.mockResolvedValueOnce(['Ab wheel']);
    await expect(run(data, 'publish_plan', { workspace: 'arjun', plan: buildSamplePlanDraft() })).rejects.toThrow(
      "- 'Ab wheel'"
    );
    expect(data.publishPlan).not.toHaveBeenCalled();
  });

  it('accepts an approved drawing, also in place of a catalog one', async () => {
    const data = createFakeData();
    data.listGeneratedImages.mockResolvedValueOnce([
      { id: 'ai-1', name: 'Copenhagen Plank' },
      { id: 'ai-2', name: 'Ab wheel' },
    ]);
    await run(data, 'publish_plan', { workspace: 'arjun', plan: draftWith('Copenhagen Plank') });
    expect(data.findUnavailableCatalogImages).toHaveBeenCalledWith(['Alternating bicep curls']);
    expect(data.publishPlan).toHaveBeenCalled();
  });

  it('publishes the normalized plan with the athlete context and reports the version', async () => {
    const data = createFakeData();

    const result = await run(data, 'publish_plan', { workspace: 'arjun', plan: buildSamplePlanDraft() });

    expect(result).toEqual({
      version: 3,
      generated_on: '2026-11-08',
      warnings: [],
      message: 'Plan version 3 is now the current plan in the app.',
    });
    expect(data.publishPlan).toHaveBeenCalledWith('arjun', buildSamplePlanDraft(), {
      generatedBy: 'claude',
      athlete: { name: 'Arjun', goal: 'Strength', sessionLengthMinutes: 25 },
    });
  });

  it('publishes nothing for an unknown workspace', async () => {
    const data = createFakeData();
    await expect(run(data, 'publish_plan', { workspace: 'ghost', plan: buildSamplePlanDraft() })).rejects.toThrow(
      TrainerToolError
    );
    expect(data.publishPlan).not.toHaveBeenCalled();
  });

  it('publishes nothing when the plan fails validation after cleaning', async () => {
    const data = createFakeData();
    const tool = getTool(createTrainerTools(data), 'publish_plan');
    const draft = { ...buildSamplePlanDraft(), summary: '   ' };

    await expect(tool.run({ workspace: 'arjun', plan: draft, generated_by: 'claude' })).rejects.toThrow(
      'Plan is invalid; nothing was published'
    );
    expect(data.publishPlan).not.toHaveBeenCalled();
  });
});
