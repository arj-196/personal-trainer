# Every published exercise has an image, drawn by Claude when the catalog has none

Claude picks exercises freely, and any name outside the 265-entry wger catalog showed no image. A validation warning did not prevent that, so `publish_plan` now refuses a plan with an exercise that has no usable image.

**Where images come from.** An approved drawing wins, then the wger catalog, then [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (imported at a pinned commit). Names match ignoring case, punctuation, and plurals, plus a short curated alias list. Anything less certain is only suggested, because a wrong image is worse than a missing one; `validate_plan` also returns which catalog entry each exercise will show so Claude can check it is the same movement.

**Drawings.** Claude writes a flat SVG illustration during the coaching session and stores it as a draft with `save_exercise_drawing`. A drawing can show wrong form, so the app ignores it until the athlete accepts it and Claude calls `approve_exercise_image`; the app labels it "Drawn by Claude". An image model through OpenRouter was built first and dropped before release: the athlete preferred no extra key or bill over photo-like pictures. The app still makes no LLM calls.

SVG can carry scripts, so `exercise-drawing.ts` accepts only an allowlist of plain shapes and attributes, and the image route sends a Content-Security-Policy that blocks everything.

**Hosting.** Images live in Postgres (`exercise_images`) and are served from `/api/exercise-images/<id>`. At this size a table needs no new service. A catalog image is copied on first use, and publishing copies every image in the plan, so a dead source link cannot break a published plan. Rows are never replaced, so ids can be cached forever.

**Consequences.**
- Image URLs are resolved from the exercise name when a plan is read, so older plans gain images added later.
- Re-publishing an old plan is refused until its exercises all have images.
- free-exercise-db does not vouch for the copyright of its images. Review this before making the app public.
