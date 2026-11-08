import type { WorkoutPlanDraft } from './plan-draft';

/** A valid two-day Workout Plan draft for tests. Exercise names exist in the exercise catalog. */
export function buildSamplePlanDraft(): WorkoutPlanDraft {
  return {
    summary: 'Two full-body days focused on squat strength.',
    progression_note: 'Add one rep per set when every set reaches RPE 7.',
    next_checkin_prompt: 'Report squat RPE and any knee discomfort.',
    coach_notes_focus: ['Brace before every squat rep.'],
    coach_notes_cautions: [],
    days: [
      {
        day_label: 'Day 1',
        focus: 'Lower body',
        warmup: 'Bike and bodyweight squats.',
        warmup_active_seconds: 300,
        exercises: [
          {
            name: 'Barbell Squat',
            prescription: '4 sets x 6-8 reps @ RPE 7',
            notes: 'Control the descent.',
            sets: 4,
            active_seconds: 45,
            rest_between_sets_seconds: 120,
            rest_between_exercises_seconds: 120,
          },
          {
            name: 'Ab wheel',
            prescription: '3 sets x 8 reps',
            notes: 'Keep ribs down.',
            sets: 3,
            active_seconds: 30,
            rest_between_sets_seconds: 60,
            rest_between_exercises_seconds: 60,
          },
        ],
        finisher: 'Farmer carries.',
        finisher_active_seconds: 240,
        recovery: 'Hip flexor stretch.',
        recovery_active_seconds: 180,
      },
      {
        day_label: 'Day 2',
        focus: 'Upper body',
        warmup: 'Band pull-aparts.',
        warmup_active_seconds: 300,
        exercises: [
          {
            name: 'Alternating bicep curls',
            prescription: '3 sets x 10-12 reps',
            notes: 'No swinging.',
            sets: 3,
            active_seconds: 40,
            rest_between_sets_seconds: 60,
            rest_between_exercises_seconds: 90,
          },
        ],
        finisher: 'Push-up ladder.',
        finisher_active_seconds: 300,
        recovery: 'Chest stretch.',
        recovery_active_seconds: 180,
      },
    ],
  };
}
