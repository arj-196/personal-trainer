import { searchExercises } from '@personal-trainer/shared/exercise-library';
import { estimateDayMinutes, planDraftSchema, validatePlanDraft } from '@personal-trainer/shared/plan-draft';
import { z } from 'zod';

import { createLogger } from '../logger';
import type { PlanVersionRecord, PlanVersionSummary, PublishedPlan } from '../plans';
import type { AthleteProfileRecord, CheckInRecord } from '../workspaces';
import type { PlanAthleteContext, WorkoutPlanDraft } from '@personal-trainer/shared/plan-draft';

const logger = createLogger('app_web.mcp.tools');

/** Data access the trainer tools need; the route wires the Postgres implementations. */
export type TrainerData = {
  listWorkspaces(): Promise<string[]>;
  readAthleteProfile(workspace: string): Promise<AthleteProfileRecord | null>;
  saveAthleteProfile(workspace: string, profile: AthleteProfileRecord): Promise<void>;
  listCheckIns(workspace: string): Promise<CheckInRecord[]>;
  upsertCheckIn(workspace: string, checkIn: CheckInRecord): Promise<void>;
  listPlanVersions(workspace: string): Promise<PlanVersionSummary[]>;
  readPlanVersion(workspace: string, version?: number): Promise<PlanVersionRecord | null>;
  publishPlan(
    workspace: string,
    draft: WorkoutPlanDraft,
    options: { generatedBy: string; athlete: PlanAthleteContext }
  ): Promise<PublishedPlan>;
  newId(): string;
};

/** An expected failure the caller can fix (unknown workspace, invalid plan). */
export class TrainerToolError extends Error {}

type ToolAnnotations = {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
};

export type TrainerTool<Schema extends z.ZodObject = z.ZodObject> = {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  annotations: ToolAnnotations;
  run(args: z.infer<Schema>): Promise<unknown>;
};

function defineTool<Schema extends z.ZodObject>(tool: TrainerTool<Schema>): TrainerTool {
  return tool as unknown as TrainerTool;
}

const READ_ONLY: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
const WRITE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const workspaceArg = z.string().min(1).describe('Workspace slug, e.g. "arjun". Use list_workspaces when unsure.');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');
const rating = (label: string) => z.number().int().min(1).max(10).describe(`${label}, 1-10.`);
const stringList = (description: string) => z.array(z.string()).describe(description);

function profileOutput(profile: AthleteProfileRecord) {
  return {
    workspace: profile.workspaceSlug,
    name: profile.name,
    age: profile.age,
    sex: profile.sex,
    height_cm: profile.heightCm,
    weight_kg: profile.weightKg,
    goal: profile.goal,
    experience_level: profile.experienceLevel,
    training_days: profile.trainingDays,
    session_length_minutes: profile.sessionLengthMinutes,
    equipment: profile.equipment,
    limitations: profile.limitations,
    preferred_focus: profile.preferredFocus,
    cardio_preference: profile.cardioPreference,
    notes: profile.notes,
  };
}

function checkInOutput(checkIn: CheckInRecord) {
  return {
    check_in_date: checkIn.checkInDate,
    workouts_completed: checkIn.workoutsCompleted,
    workouts_planned: checkIn.workoutsPlanned,
    average_difficulty: checkIn.averageDifficulty,
    energy: checkIn.energy,
    soreness: checkIn.soreness,
    body_weight_kg: checkIn.bodyWeightKg,
    wins: checkIn.wins,
    struggles: checkIn.struggles,
    notes: checkIn.notes,
  };
}

function planSummaryOutput(summary: PlanVersionSummary) {
  return {
    version: summary.version,
    generated_on: summary.generatedOn,
    generated_by: summary.generatedBy,
    is_current: summary.isCurrent,
    day_count: summary.dayCount,
    summary: summary.summary,
  };
}

function planOutput(record: PlanVersionRecord) {
  const { plan, ...summary } = record;
  const { generated_on: _generatedOn, plan_version: _planVersion, planner_backend: _plannerBackend, ...draft } = plan;
  return { ...planSummaryOutput(summary), plan: draft };
}

function dayMinutes(plan: WorkoutPlanDraft) {
  return plan.days.map((day) => ({ day_label: day.day_label, estimated_minutes: estimateDayMinutes(day) }));
}

export function createTrainerTools(data: TrainerData): TrainerTool[] {
  async function requireProfile(workspace: string): Promise<AthleteProfileRecord> {
    const profile = await data.readAthleteProfile(workspace);
    if (!profile) {
      const known = await data.listWorkspaces();
      throw new TrainerToolError(
        `Workspace '${workspace}' not found. Known workspaces: ${known.length > 0 ? known.join(', ') : 'none'}.`
      );
    }
    return profile;
  }

  return [
    defineTool({
      name: 'list_workspaces',
      title: 'List workspaces',
      description: 'List Workspace slugs. Each Workspace holds one athlete: profile, check-ins, and plan versions.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
      run: async () => ({ workspaces: await data.listWorkspaces() }),
    }),

    defineTool({
      name: 'get_profile',
      title: 'Get athlete profile',
      description:
        "Read the Athlete Profile: goal, experience, training days, session length, equipment, limitations, preferences, and the athlete's standing notes.",
      inputSchema: z.object({ workspace: workspaceArg }),
      annotations: READ_ONLY,
      run: async ({ workspace }) => profileOutput(await requireProfile(workspace)),
    }),

    defineTool({
      name: 'update_profile',
      title: 'Update athlete profile',
      description:
        'Change Athlete Profile fields. Send only the fields to change; list fields replace the whole list, so read the profile first and send the full new list. Returns the updated profile.',
      inputSchema: z.object({
        workspace: workspaceArg,
        name: z.string().min(1).optional(),
        age: z.number().int().positive().nullable().optional(),
        sex: z.string().optional(),
        height_cm: z.number().int().positive().nullable().optional(),
        weight_kg: z.number().positive().nullable().optional(),
        goal: z.string().optional(),
        experience_level: z.string().optional(),
        training_days: z.number().int().min(1).max(7).optional(),
        session_length_minutes: z.number().int().positive().optional(),
        equipment: stringList('Available equipment.').optional(),
        limitations: stringList('Injuries, pain, or movement limits.').optional(),
        preferred_focus: stringList('Body areas or qualities to emphasise.').optional(),
        cardio_preference: z.string().optional(),
        notes: stringList('Standing notes about the athlete, such as likes, dislikes, and schedule.').optional(),
      }),
      annotations: { ...WRITE, idempotentHint: true },
      run: async ({ workspace, ...changes }) => {
        const current = await requireProfile(workspace);
        const updated: AthleteProfileRecord = {
          ...current,
          name: changes.name ?? current.name,
          age: changes.age !== undefined ? changes.age : current.age,
          sex: changes.sex ?? current.sex,
          heightCm: changes.height_cm !== undefined ? changes.height_cm : current.heightCm,
          weightKg: changes.weight_kg !== undefined ? changes.weight_kg : current.weightKg,
          goal: changes.goal ?? current.goal,
          experienceLevel: changes.experience_level ?? current.experienceLevel,
          trainingDays: changes.training_days ?? current.trainingDays,
          sessionLengthMinutes: changes.session_length_minutes ?? current.sessionLengthMinutes,
          equipment: changes.equipment ?? current.equipment,
          limitations: changes.limitations ?? current.limitations,
          preferredFocus: changes.preferred_focus ?? current.preferredFocus,
          cardioPreference: changes.cardio_preference ?? current.cardioPreference,
          notes: changes.notes ?? current.notes,
        };
        await data.saveAthleteProfile(workspace, updated);
        logger.info('Updated athlete profile', { workspace, fields: Object.keys(changes) });
        return profileOutput(updated);
      },
    }),

    defineTool({
      name: 'list_check_ins',
      title: 'List check-ins',
      description:
        'Read Check-ins, newest first: adherence, difficulty, energy, soreness (1-10), body weight, wins, struggles, and notes.',
      inputSchema: z.object({
        workspace: workspaceArg,
        limit: z.number().int().min(1).max(200).default(10).describe('How many recent check-ins to return.'),
      }),
      annotations: READ_ONLY,
      run: async ({ workspace, limit }) => {
        await requireProfile(workspace);
        const checkIns = await data.listCheckIns(workspace);
        return { total: checkIns.length, check_ins: checkIns.slice(0, limit).map(checkInOutput) };
      },
    }),

    defineTool({
      name: 'save_check_in',
      title: 'Save check-in',
      description:
        'Create or replace the Check-in for a date. Saving a date that already has a check-in overwrites it, so merge with list_check_ins first when amending.',
      inputSchema: z.object({
        workspace: workspaceArg,
        check_in_date: isoDate.describe('Check-in date, YYYY-MM-DD.'),
        workouts_completed: z.number().int().min(0),
        workouts_planned: z.number().int().min(0),
        average_difficulty: rating('Average session difficulty'),
        energy: rating('Energy'),
        soreness: rating('Soreness'),
        body_weight_kg: z.number().positive().nullable().default(null),
        wins: stringList('What went well.').default([]),
        struggles: stringList('What was hard, including pain.').default([]),
        notes: stringList('Anything else the athlete said.').default([]),
      }),
      annotations: { ...WRITE, idempotentHint: true },
      run: async ({ workspace, ...checkIn }) => {
        await requireProfile(workspace);
        const record: CheckInRecord = {
          id: data.newId(),
          checkInDate: checkIn.check_in_date,
          workoutsCompleted: checkIn.workouts_completed,
          workoutsPlanned: checkIn.workouts_planned,
          averageDifficulty: checkIn.average_difficulty,
          energy: checkIn.energy,
          soreness: checkIn.soreness,
          bodyWeightKg: checkIn.body_weight_kg,
          wins: checkIn.wins,
          struggles: checkIn.struggles,
          notes: checkIn.notes,
        };
        await data.upsertCheckIn(workspace, record);
        logger.info('Saved check-in', { workspace, checkInDate: record.checkInDate });
        return { saved: checkInOutput(record) };
      },
    }),

    defineTool({
      name: 'get_current_plan',
      title: 'Get current plan',
      description:
        'Read the Workout Plan the app currently shows, in the same JSON shape publish_plan accepts. Returns plan: null when none exists.',
      inputSchema: z.object({ workspace: workspaceArg }),
      annotations: READ_ONLY,
      run: async ({ workspace }) => {
        await requireProfile(workspace);
        const record = await data.readPlanVersion(workspace);
        return record ? planOutput(record) : { plan: null };
      },
    }),

    defineTool({
      name: 'list_plans',
      title: 'List plan versions',
      description: 'List every published Workout Plan version, newest first, with date, author, and summary.',
      inputSchema: z.object({ workspace: workspaceArg }),
      annotations: READ_ONLY,
      run: async ({ workspace }) => {
        await requireProfile(workspace);
        return { versions: (await data.listPlanVersions(workspace)).map(planSummaryOutput) };
      },
    }),

    defineTool({
      name: 'get_plan',
      title: 'Get plan version',
      description: 'Read one past or current Workout Plan version in full.',
      inputSchema: z.object({ workspace: workspaceArg, version: z.number().int().positive() }),
      annotations: READ_ONLY,
      run: async ({ workspace, version }) => {
        await requireProfile(workspace);
        const record = await data.readPlanVersion(workspace, version);
        if (!record) {
          throw new TrainerToolError(`Workspace '${workspace}' has no plan version ${version}. Use list_plans.`);
        }
        return planOutput(record);
      },
    }),

    defineTool({
      name: 'search_exercises',
      title: 'Search exercise catalog',
      description:
        'Search the exercise catalog. The app shows an image only for exercises whose plan name matches a catalog name, so use the returned name verbatim when it fits.',
      inputSchema: z.object({
        query: z.string().min(1).describe('Exercise name or keywords, e.g. "romanian deadlift" or "row".'),
        limit: z.number().int().min(1).max(25).default(8),
      }),
      annotations: READ_ONLY,
      run: async ({ query, limit }) => ({ results: searchExercises(query, limit) }),
    }),

    defineTool({
      name: 'validate_plan',
      title: 'Validate plan draft',
      description:
        'Check a Workout Plan draft without saving it. Returns the normalized plan, estimated minutes per day, and warnings (exercises without a catalog image, days far from the target session length). Pass workspace to check against that athlete.',
      inputSchema: z.object({
        workspace: workspaceArg.optional(),
        plan: planDraftSchema,
      }),
      annotations: READ_ONLY,
      run: async ({ workspace, plan }) => {
        const profile = workspace ? await requireProfile(workspace) : null;
        const result = validatePlanDraft(plan, { sessionLengthMinutes: profile?.sessionLengthMinutes });
        if (!result.ok) {
          return { valid: false, errors: result.errors };
        }
        return { valid: true, warnings: result.warnings, day_minutes: dayMinutes(result.plan), plan: result.plan };
      },
    }),

    defineTool({
      name: 'publish_plan',
      title: 'Publish plan',
      description:
        'Save a Workout Plan as the next version and make it the plan the app shows. Call only after the athlete has approved this exact plan in the conversation. Earlier versions are kept; to roll back, read one with get_plan and publish it again.',
      inputSchema: z.object({
        workspace: workspaceArg,
        plan: planDraftSchema,
        generated_by: z
          .string()
          .min(1)
          .default('claude')
          .describe('Shown in the app as "Generated by", e.g. "claude (Arnold + Dr Mike approved)".'),
      }),
      annotations: WRITE,
      run: async ({ workspace, plan, generated_by }) => {
        const profile = await requireProfile(workspace);
        const result = validatePlanDraft(plan, { sessionLengthMinutes: profile.sessionLengthMinutes });
        if (!result.ok) {
          throw new TrainerToolError(`Plan is invalid; nothing was published:\n- ${result.errors.join('\n- ')}`);
        }
        const published = await data.publishPlan(workspace, result.plan, {
          generatedBy: generated_by,
          athlete: { name: profile.name, goal: profile.goal, sessionLengthMinutes: profile.sessionLengthMinutes },
        });
        return {
          version: published.version,
          generated_on: published.generatedOn,
          warnings: result.warnings,
          message: `Plan version ${published.version} is now the current plan in the app.`,
        };
      },
    }),
  ];
}
