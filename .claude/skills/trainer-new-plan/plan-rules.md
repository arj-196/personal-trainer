# Workout Plan rules

How to write a plan draft that `validate_plan` and `publish_plan` accept and that the phone app can run. The tools' input schema is the source of truth for field names; this file covers the judgement around them.

## Programming

- Choose the split, exercises, volume, intensity, and recovery emphasis from the profile, the recent check-ins, and the athlete remarks. No fixed split rules beyond your judgement.
- Match `training_days` and `session_length_minutes` unless recovery signals (low energy, high soreness, missed sessions) justify fewer or shorter sessions — then say so in `summary`.
- Respect every `limitations` entry and every pain report: swap, reduce, or add a stop rule in `notes`.
- Progress from the current plan rather than starting over, unless the athlete asked for a new direction or the check-ins show it stalled.

## Fields

- `day_label`: `Day 1`, `Day 2`, … in order. `focus` is short, e.g. `Upper push`.
- `prescription`: compact, e.g. `4 sets x 6-8 reps @ RPE 7`. Put cues and swap options in `notes`.
- Timing is integer seconds and drives the app's session timer:
  - `sets` × `active_seconds` is the work; `rest_between_sets_seconds` follows every set but the last; `rest_between_exercises_seconds` follows the last set.
  - `warmup_active_seconds`, `finisher_active_seconds`, `recovery_active_seconds` time those blocks.
  - `validate_plan` returns `day_minutes`; keep each day near the target session length.
- `summary`, `progression_note`, `warmup`, `finisher`, `recovery`, `next_checkin_prompt`: one or two plain sentences each.
- `coach_notes_focus`: the week's main priorities. `coach_notes_cautions`: pain, recovery, or execution risks — leave empty when none apply.

## Exercise names

The app shows an exercise image only when the name matches the exercise catalog. Run `search_exercises` for each movement and use the returned `name` verbatim when it fits. An exercise outside the catalog is fine when it is clearly better for the athlete; `validate_plan` will warn and suggest the closest catalog names.
