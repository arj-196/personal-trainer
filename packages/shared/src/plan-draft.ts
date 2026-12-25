import { z } from 'zod';

import { catalogImagePath, getExactExerciseReference, suggestExerciseNames } from './exercise-library';

const nonBlank = (description: string) => z.string().regex(/\S/, 'must contain text').describe(description);
const positiveSeconds = (description: string) => z.number().int().positive().describe(description);

export const planExerciseSchema = z
  .object({
    name: nonBlank(
      'Exercise name. Use the exact name returned by search_exercises when one fits; every published exercise needs an image.'
    ),
    prescription: nonBlank("Compact prescription, e.g. '4 sets x 6-8 reps @ RPE 7'."),
    notes: nonBlank('Short coaching note for this exercise.'),
    sets: z.number().int().positive().describe('Number of sets.'),
    active_seconds: positiveSeconds('Work duration of one set, in seconds.'),
    rest_between_sets_seconds: positiveSeconds('Rest between sets, in seconds.'),
    rest_between_exercises_seconds: positiveSeconds('Rest after the last set before the next exercise, in seconds.'),
  })
  .strict();

export const planDaySchema = z
  .object({
    day_label: nonBlank("'Day 1', 'Day 2', and so on."),
    focus: nonBlank('Short focus of the day, e.g. Upper push.'),
    warmup: nonBlank('Warm-up description.'),
    warmup_active_seconds: positiveSeconds('Warm-up duration, in seconds.'),
    exercises: z.array(planExerciseSchema).min(1),
    finisher: nonBlank('Finisher description.'),
    finisher_active_seconds: positiveSeconds('Finisher duration, in seconds.'),
    recovery: nonBlank('Cool-down or recovery description.'),
    recovery_active_seconds: positiveSeconds('Recovery duration, in seconds.'),
  })
  .strict();

export const planDraftSchema = z
  .object({
    summary: nonBlank('One or two sentences on the plan.'),
    progression_note: nonBlank('How to progress during the week.'),
    next_checkin_prompt: nonBlank('What the athlete should report at the next check-in.'),
    coach_notes_focus: z.array(z.string()).default([]).describe('Main coaching priorities for the week.'),
    coach_notes_cautions: z
      .array(z.string())
      .default([])
      .describe('Pain, recovery, or execution risks. Empty when none apply.'),
    days: z.array(planDaySchema).min(1).max(7),
  })
  .strict();

export type PlanExercise = z.infer<typeof planExerciseSchema>;
export type PlanDay = z.infer<typeof planDaySchema>;
export type WorkoutPlanDraft = z.infer<typeof planDraftSchema>;

/** The `raw_plan` JSON stored for every Workout Plan version. */
export type StoredWorkoutPlan = WorkoutPlanDraft & {
  generated_on: string;
  plan_version: number;
  planner_backend: string;
};

export type PlanAthleteContext = {
  name: string;
  goal: string;
  sessionLengthMinutes: number;
};

/** An exercise the catalog has no image for, with the closest names that have one. */
export type MissingImage = { exercise: string; suggestions: string[] };

export type PlanValidationResult =
  | { ok: true; plan: WorkoutPlanDraft; warnings: string[]; missingImages: MissingImage[] }
  | { ok: false; errors: string[] };

const SESSION_LENGTH_UPPER_TOLERANCE = 1.2;
const SESSION_LENGTH_LOWER_TOLERANCE = 0.6;

function cleanText(value: string): string {
  return value.trim().split(/\s+/).filter(Boolean).join(' ');
}

function formatIssuePath(path: PropertyKey[]): string {
  return path.reduce<string>((result, segment) => {
    if (typeof segment === 'number') {
      return `${result}[${segment}]`;
    }
    return result ? `${result}.${String(segment)}` : String(segment);
  }, '');
}

/** Estimated minutes for one Workout Day, using the same timing fields the app's session timer uses. */
export function estimateDayMinutes(day: PlanDay): number {
  const exerciseSeconds = day.exercises.reduce(
    (total, exercise) =>
      total +
      exercise.sets * exercise.active_seconds +
      Math.max(0, exercise.sets - 1) * exercise.rest_between_sets_seconds +
      exercise.rest_between_exercises_seconds,
    0
  );
  const totalSeconds =
    day.warmup_active_seconds + exerciseSeconds + day.finisher_active_seconds + day.recovery_active_seconds;
  return Math.round(totalSeconds / 60);
}

/**
 * Validate a Workout Plan draft and normalize it for publishing.
 *
 * Cleans whitespace, fixes day labels, and maps exercise names to the catalog's
 * canonical names. Warnings flag days far from the athlete's session length, which
 * still publish. `missingImages` lists exercises without a catalog image; the
 * caller decides whether a generated image covers them.
 */
export function validatePlanDraft(input: unknown, options: { sessionLengthMinutes?: number } = {}): PlanValidationResult {
  const parsed = planDraftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => {
        const path = formatIssuePath(issue.path);
        return path ? `${path}: ${issue.message}` : issue.message;
      }),
    };
  }

  const warnings: string[] = [];
  const draft = parsed.data;
  const missingImages = new Map<string, MissingImage>();
  const days = draft.days.map((day, dayIndex) => {
    const label = cleanText(day.day_label);
    const exercises = day.exercises.map((exercise) => {
      const cleaned = cleanText(exercise.name);
      const name = getExactExerciseReference(cleaned)?.name ?? cleaned;
      if (!catalogImagePath(name)) {
        missingImages.set(name, { exercise: name, suggestions: suggestExerciseNames(name) });
      }
      return {
        ...exercise,
        name,
        prescription: cleanText(exercise.prescription),
        notes: cleanText(exercise.notes),
      };
    });
    return {
      ...day,
      day_label: label.toLowerCase().startsWith('day ') ? label : `Day ${dayIndex + 1}`,
      focus: cleanText(day.focus),
      warmup: cleanText(day.warmup),
      exercises,
      finisher: cleanText(day.finisher),
      recovery: cleanText(day.recovery),
    };
  });

  const target = options.sessionLengthMinutes;
  if (target && target > 0) {
    days.forEach((day) => {
      const minutes = estimateDayMinutes(day);
      if (minutes > target * SESSION_LENGTH_UPPER_TOLERANCE || minutes < target * SESSION_LENGTH_LOWER_TOLERANCE) {
        warnings.push(`${day.day_label} is about ${minutes} minutes; the athlete's target session length is ${target} minutes.`);
      }
    });
  }

  return {
    ok: true,
    warnings,
    missingImages: [...missingImages.values()],
    plan: {
      summary: cleanText(draft.summary),
      progression_note: cleanText(draft.progression_note),
      next_checkin_prompt: cleanText(draft.next_checkin_prompt),
      coach_notes_focus: draft.coach_notes_focus.map(cleanText).filter(Boolean),
      coach_notes_cautions: draft.coach_notes_cautions.map(cleanText).filter(Boolean),
      days,
    },
  };
}

/** Build the `rendered_plan` JSON the web app reads to show a Workout Plan. */
export function buildRenderedPlan(plan: StoredWorkoutPlan, athlete: PlanAthleteContext): Record<string, unknown> {
  return {
    title: `${athlete.name}'s Training Plan`,
    meta: [
      { label: 'Generated on', value: plan.generated_on },
      { label: 'Plan version', value: String(plan.plan_version) },
      { label: 'Generated by', value: plan.planner_backend || 'manual' },
      { label: 'Goal', value: athlete.goal },
      { label: 'Weekly training days', value: String(plan.days.length) },
      { label: 'Target session length', value: `${athlete.sessionLengthMinutes} minutes` },
    ],
    summary: plan.summary,
    progression: plan.progression_note,
    days: plan.days.map((day) => ({
      heading: `${day.day_label}: ${day.focus}`,
      warmup: day.warmup,
      warmupActiveSeconds: day.warmup_active_seconds,
      exercises: day.exercises.map((exercise) => ({
        name: exercise.name,
        prescription: exercise.prescription,
        notes: exercise.notes,
        sets: exercise.sets,
        activeSeconds: exercise.active_seconds,
        restBetweenSetsSeconds: exercise.rest_between_sets_seconds,
        restBetweenExercisesSeconds: exercise.rest_between_exercises_seconds,
        imageUrl: catalogImagePath(exercise.name),
      })),
      finisher: day.finisher,
      finisherActiveSeconds: day.finisher_active_seconds,
      recovery: day.recovery,
      recoveryActiveSeconds: day.recovery_active_seconds,
    })),
    nextCheckIn: plan.next_checkin_prompt,
    rawPlan: plan,
  };
}
