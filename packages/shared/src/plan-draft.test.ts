import { describe, expect, it } from 'vitest';

import { buildRenderedPlan, estimateDayMinutes, validatePlanDraft, type StoredWorkoutPlan } from './plan-draft';
import { buildSamplePlanDraft } from './testing';

describe('validatePlanDraft', () => {
  it('accepts a valid draft without warnings', () => {
    const result = validatePlanDraft(buildSamplePlanDraft());
    expect(result).toEqual({ ok: true, plan: buildSamplePlanDraft(), warnings: [], missingImages: [] });
  });

  it('reports every schema problem with its path', () => {
    const draft = buildSamplePlanDraft() as Record<string, unknown>;
    const days = draft.days as Array<Record<string, unknown>>;
    days[0].warmup_active_seconds = 0;
    (days[1].exercises as Array<Record<string, unknown>>)[0].sets = 2.5;
    draft.summary = '   ';

    const result = validatePlanDraft(draft);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^summary: /),
          expect.stringMatching(/^days\[0\]\.warmup_active_seconds: /),
          expect.stringMatching(/^days\[1\]\.exercises\[0\]\.sets: /),
        ])
      );
    }
  });

  it('rejects unknown fields so typos are caught', () => {
    const draft = { ...buildSamplePlanDraft(), sumary: 'typo' };
    const result = validatePlanDraft(draft);
    expect(result.ok).toBe(false);
  });

  it('rejects plans with more than seven days', () => {
    const draft = buildSamplePlanDraft();
    draft.days = Array.from({ length: 8 }, () => draft.days[0]);
    expect(validatePlanDraft(draft).ok).toBe(false);
  });

  it('cleans whitespace, fixes day labels, and canonicalizes catalog names', () => {
    const draft = buildSamplePlanDraft();
    draft.summary = '  Two   days. ';
    draft.days[0].day_label = 'Monday';
    draft.days[0].exercises[0].name = '  barbell   SQUAT ';
    draft.coach_notes_cautions = ['  ', ' Knees '];

    const result = validatePlanDraft(draft);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plan.summary).toBe('Two days.');
      expect(result.plan.days[0].day_label).toBe('Day 1');
      expect(result.plan.days[0].exercises[0].name).toBe('Barbell Squat');
      expect(result.plan.coach_notes_cautions).toEqual(['Knees']);
      expect(result.warnings).toEqual([]);
    }
  });

  it('defaults missing coach note lists to empty', () => {
    const { coach_notes_focus: _focus, coach_notes_cautions: _cautions, ...draft } = buildSamplePlanDraft();
    const result = validatePlanDraft(draft);
    expect(result.ok && result.plan.coach_notes_focus).toEqual([]);
  });

  it('lists each exercise without a catalog image once, with close names', () => {
    const draft = buildSamplePlanDraft();
    draft.days[0].exercises[0].name = 'Barbel Squatt';
    draft.days[1].exercises[0].name = 'Barbel Squatt';

    const result = validatePlanDraft(draft);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plan.days[0].exercises[0].name).toBe('Barbel Squatt');
      expect(result.warnings).toEqual([]);
      expect(result.missingImages).toEqual([
        { exercise: 'Barbel Squatt', suggestions: expect.arrayContaining(['Barbell Squat']) },
      ]);
    }
  });

  it('keeps the written name when an alias supplies the image', () => {
    const draft = buildSamplePlanDraft();
    draft.days[0].exercises[0].name = 'Bulgarian Split Squat';

    const result = validatePlanDraft(draft);

    expect(result.ok && result.missingImages).toEqual([]);
    expect(result.ok && result.plan.days[0].exercises[0].name).toBe('Bulgarian Split Squat');
  });

  it('warns when a day is far from the target session length', () => {
    const result = validatePlanDraft(buildSamplePlanDraft(), { sessionLengthMinutes: 90 });
    expect(result.ok && result.warnings).toEqual([
      expect.stringContaining('Day 1 is about'),
      expect.stringContaining('Day 2 is about'),
    ]);
  });
});

describe('estimateDayMinutes', () => {
  it('sums warm-up, sets, rests, finisher, and recovery', () => {
    const day = buildSamplePlanDraft().days[1];
    // 300 warm-up + (3*40 + 2*60 + 90) + 300 finisher + 180 recovery = 1110s
    expect(estimateDayMinutes(day)).toBe(19);
  });
});

describe('buildRenderedPlan', () => {
  it('builds the app plan payload with catalog images and the raw plan', () => {
    const plan: StoredWorkoutPlan = {
      ...buildSamplePlanDraft(),
      generated_on: '2026-11-08',
      plan_version: 4,
      planner_backend: 'claude',
    };
    plan.days[1].exercises[0].name = 'Mystery move';

    const rendered = buildRenderedPlan(plan, { name: 'Arjun', goal: 'Strength', sessionLengthMinutes: 45 });

    expect(rendered).toMatchObject({
      title: "Arjun's Training Plan",
      summary: plan.summary,
      progression: plan.progression_note,
      nextCheckIn: plan.next_checkin_prompt,
      rawPlan: plan,
    });
    expect(rendered.meta).toContainEqual({ label: 'Generated by', value: 'claude' });
    expect(rendered.meta).toContainEqual({ label: 'Weekly training days', value: '2' });
    const days = rendered.days as Array<{ heading: string; exercises: Array<{ imageUrl: string | null }> }>;
    expect(days[0].heading).toBe('Day 1: Lower body');
    expect(days[0].exercises[0].imageUrl).toMatch(/^\/api\/exercise-images\/catalog-/);
    expect(days[1].exercises[0].imageUrl).toBeNull();
  });
});
