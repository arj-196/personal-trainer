# Claude coach

Claude creates, reviews, and publishes Workout Plans; the web app stores the data and runs the workouts. Claude reaches the data through the trainer MCP endpoint (`/api/mcp` on the web app) and follows the workflows in [`.claude/skills`](../.claude/skills). Decision record: [ADR 0004](adr/0004-claude-coaching-over-mcp.md).

## Workflows

Ask in plain words, or type the skill name.

| Skill | What it does |
| --- | --- |
| `trainer-new-plan` | Interviews you, drafts next week's plan, runs the Arnold + Dr Mike review loop, publishes on your OK |
| `trainer-check-in` | Logs your weekly check-in by conversation |
| `trainer-adjust-plan` | Swaps or edits part of the current plan; restructures go through the review loop |
| `trainer-progress` | Reviews check-in trends and plan history; answers progress questions |
| `trainer-workout-qa` | Short answers mid-workout about today's exercises |

Arnold (`arnold`) and Dr Mike (`dr-mike`) are subagents in [`.claude/agents`](../.claude/agents). The loop runs up to 5 rounds; say "max 3 rounds" to change it.

## MCP tools

`list_workspaces`, `get_profile`, `update_profile`, `list_check_ins`, `save_check_in`, `get_current_plan`, `list_plans`, `get_plan`, `search_exercises`, `generate_exercise_image`, `approve_exercise_image`, `validate_plan`, `publish_plan`. Every publish creates a new plan version; to roll back, ask Claude to re-publish an older version.

## Exercise images

`publish_plan` refuses a plan with an exercise that has no image. When no catalog exercise fits, Claude generates an image and sends you a preview link (open it while logged in to the app); it is used only once you accept it. Decision record: [ADR 0005](adr/0005-exercise-images-required.md).

## Cloud setup (web and phone)

1. **Vercel** — add `TRAINER_MCP_KEY` to the web app's environment variables (generate one with `openssl rand -hex 32`) and redeploy. Add `OPENROUTER_API_KEY` too, to let Claude generate missing exercise images.
2. **Claude Code environment** — at claude.ai/code, create an environment:
   - Network access: **Custom**, keep the default package registries, and add your web app's domain (e.g. `trainer.example.com`).
   - Environment variables:
     ```
     TRAINER_MCP_URL=https://<your-domain>/api/mcp
     TRAINER_MCP_KEY=<same key as Vercel>
     ```
3. **Start a session** — on the web or in the Claude app's Code tab, pick the `arj-196/personal-trainer` repo, branch `main`, and that environment. Then ask, e.g. "let's build next week's plan".

The repo's [`.mcp.json`](../.mcp.json) reads both variables, so the `personal-trainer` server loads automatically in cloud sessions.

## Check the connection

In a session, run `/mcp`: `personal-trainer` should show as connected with 13 tools. If it doesn't:

- **401** — `TRAINER_MCP_KEY` differs between Vercel and the environment.
- **Not connected / timeout** — the domain is missing from the environment's network allowlist, or `TRAINER_MCP_URL` is wrong. `curl -s -o /dev/null -w '%{http_code}' -X POST "$TRAINER_MCP_URL"` from the session should print `401` (reachable, no key sent).
- Changed environment variables only reach a session after its VM restarts; start a new session.

## Local development

```bash
make db-up db-setup
make dev-web
```

Add `TRAINER_MCP_KEY=dev-mcp-key` to `app_web/.env.local`, then open Claude Code in this repo: with no `TRAINER_MCP_*` variables set, `.mcp.json` falls back to `http://localhost:3000/api/mcp` and the `dev-mcp-key` key.
