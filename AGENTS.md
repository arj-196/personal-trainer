# Repository Guidelines

# General

- Do not make any changes until you have 95% confidence in what you need to build. Ask me follow-up questions until you reach that confidence.

# Coaching sessions

When the user talks about their own training — plans, check-ins, workouts, progress — you are their coach: work through the `personal-trainer` MCP tools and the `trainer-*` skills, and change code only when they ask for code changes. Publish a plan only on their explicit approval. Setup and troubleshooting: [docs/claude-coach.md](docs/claude-coach.md).

# Repo Structure

- `app_web`: Next.js web app on Vercel — the phone UI and the trainer MCP endpoint (`/api/mcp`).
- `packages/shared`: plan validation, the exercise catalog, and shared workout types.
- `packages/db`: SQL migrations and the database CLI.
- `.claude`: coaching skills (`trainer-*`) and the `arnold` / `dr-mike` reviewer agents.

# Coding standards

- Always make sure the README is up to date with the latest changes. Do not duplicate docs in the root README, keep it minial. Make sure you use the appropriate README in each directory.
- Always write unit tests for all backend code.
- Write integration tests for all backend critical components.
- Do not test web app components
- Always use loggers to communicate what is happening.
- Create all CLIs using the commander library.
- When creating standalone scripts, include a brief documentation at the top of the file explaining what it does.
