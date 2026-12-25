# Every published exercise has an image, generated when the catalog has none

Claude picks exercises freely, and any name outside the 265-entry wger catalog showed no image. A validation warning did not prevent that, so `publish_plan` now refuses a plan with an exercise that has no usable image.

**Where images come from.** An approved generated image wins, then the wger catalog, then [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (imported at a pinned commit). Names match ignoring case, punctuation, and plurals, plus a short curated alias list. Anything less certain is only suggested, because a wrong image is worse than a missing one; `validate_plan` also returns which catalog entry each exercise will show so Claude can check it is the same movement.

**Generation.** `generate_exercise_image` calls an OpenRouter image model and stores a draft. Image models can draw unsafe form, so the app ignores a draft until the athlete accepts it and Claude calls `approve_exercise_image`. The app labels these images "AI-generated". This brings back one LLM call to the app, which [0004](0004-claude-coaching-over-mcp.md) had removed.

**Hosting.** Images live in Postgres (`exercise_images`) and are served from `/api/exercise-images/<id>`. At this size a table needs no new service. A catalog image is copied on first use, and publishing copies every image in the plan, so a dead source link cannot break a published plan. Rows are never replaced, so ids can be cached forever.

**Consequences.**
- Image URLs are resolved from the exercise name when a plan is read, so older plans gain images added later.
- Re-publishing an old plan is refused until its exercises all have images.
- free-exercise-db does not vouch for the copyright of its images. Review this before making the app public.
