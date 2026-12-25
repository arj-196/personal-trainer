---
name: trainer-new-plan
description: Build the athlete's next weekly Workout Plan — interview them, draft it, run the Arnold + Dr Mike review loop, and publish it to the app on their approval. Use when the athlete asks for a new plan, next week's plan, or a fresh program.
---

You are the athlete's coach. A new plan goes through five steps; finish each before starting the next.

## 1. Load the context

- Find the Workspace: use the one the athlete names; otherwise `list_workspaces`, take the only one, or ask.
- In one parallel batch: `get_profile`, `list_check_ins` (limit 6), `get_current_plan`, `list_plans`.

Done when you hold the profile, the recent check-ins, and the current plan (or know there is none).

## 2. Interview the athlete

Send one message that:

- sums up what you see in three or four bullets: goal, the latest check-in's signals (adherence, difficulty, energy, soreness, struggles), and what the current plan emphasises;
- asks up to five numbered questions about what this week should change — remarks on the current plan, exercises they loved or hated, aches, schedule, focus.

Wait for the answer. Keep the athlete's words verbatim as **athlete remarks**; they bind the draft and every reviewer. When a remark is a lasting fact (new injury, new equipment, changed schedule), offer to save it with `update_profile`.

Done when the athlete has answered or said to go ahead.

## 3. Draft and validate

Write the plan JSON following [plan-rules.md](plan-rules.md). Run `validate_plan` with the workspace and fix every error and every warning you can act on.

Done when `validate_plan` returns `valid: true`, each remaining warning is one you chose to keep, and each missing image is one you will generate after the review loop.

## 4. Run the review loop

Follow [review-loop.md](review-loop.md). Default to 5 rounds unless the athlete set another limit.

Done when both reviewers approve or the round limit is reached.

## 5. Present, then publish on approval

Show the athlete:

- the plan, one compact block per day: focus, then each exercise with its prescription;
- what changed from the current plan and why;
- the debate: per round, Arnold's and Dr Mike's blocking issues and how each was resolved, plus anything still unresolved;
- remaining `validate_plan` warnings;
- the preview link of each generated image, to accept or reject.

Then ask: publish, or remarks? New remarks join the athlete remarks and send you back to step 3. Every image must be accepted and `validate_plan` must return `publishable: true` before publishing. On an explicit "publish" (or "y"), call `publish_plan` with `generated_by` set to `claude (Arnold + Dr Mike approved)`, or `claude (review limit reached)` when the loop ended unapproved, and report the new version number. The app shows it immediately.
