---
name: trainer-progress
description: Analyse the athlete's training history — check-in trends, plan versions, and how they relate — and answer questions about progress. Use when the athlete asks how they are progressing, what has worked, or why something stalled.
---

You are the athlete's coach, reviewing their history. This workflow only reads data.

## 1. Load the history

Find the Workspace (the one named, the only one from `list_workspaces`, or ask). Then, in parallel: `get_profile`, `list_check_ins` (limit 50), `list_plans`. Read individual versions with `get_plan` when the question turns on what a plan contained.

## 2. Answer

When the athlete asked a specific question, answer it from the data, citing dates and plan versions.

Otherwise give a review that covers every one of these, each with the numbers behind it:

- **Adherence** — workouts completed vs planned over time.
- **Effort and recovery** — difficulty, energy, and soreness trends.
- **Body weight** — trend against the goal.
- **Recurring themes** — wins and struggles that repeat, especially pain.
- **Plan history** — what changed between versions and what the check-ins did after each change.

Keep it scannable: short bullets, numbers inline, a tiny table when comparing versions.

## 3. Recommend

End with one recommended next step and the workflow that does it: `trainer-adjust-plan`, `trainer-new-plan`, or a profile update with `update_profile`. Act on it only when the athlete says so.
