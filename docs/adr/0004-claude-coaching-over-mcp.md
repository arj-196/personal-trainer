# Claude does the coaching through an MCP endpoint on the web app; Python is retired

Supersedes [0002](0002-openrouter-llm-gateway.md) and [0003](0003-retire-push-pipeline-for-caretaker.md).

Workout Plans used to come from a fixed DeepSeek prompt pipeline (draft → Arnold and Doctor Mike review → revise, up to five rounds) run by the Python Trainer API. The pipeline was too rigid to use: the athlete always had remarks and questions about a plan and no way to feed them in, and tuning the prompts meant redeploying. All AI work now happens in Claude coaching sessions, and the app only stores data and runs workouts.

**Shape.** The Next.js app on Vercel serves a stateless Streamable HTTP MCP endpoint at `/api/mcp` (`mcp-handler`, MCP SDK v2), guarded by a single bearer key, `TRAINER_MCP_KEY`. Its tools read and write profiles, check-ins, and plan versions in Postgres, search the exercise catalog, and validate and publish plans. The coaching workflows live in this repo as Claude Code skills (`.claude/skills/trainer-*`) and two reviewer subagents (`arnold`, `dr-mike`). The athlete runs them in Claude Code cloud sessions from the web or the Claude mobile app; the cloud environment holds `TRAINER_MCP_URL` and `TRAINER_MCP_KEY` and allowlists the Vercel domain, and the repo's `.mcp.json` expands those variables. The athlete's remarks are gathered before drafting and after presenting, and a plan is published only on their explicit approval.

**Why the web app and not the Python service.** With generation and session chat gone, the Python service had nothing left to serve, and Vercel already hosts the app next to the same database. Hosting the MCP there leaves one deployable and one language. The migration runner and the prod↔local sync were ported to a TypeScript CLI (`packages/db`), plan validation and the exercise catalog to `packages/shared`.

**Consequences.**
- No LLM calls remain in the app (exercise images are the later exception, see [0005](0005-exercise-images-required.md)): OpenRouter, the generation job queue (table dropped in migration `0003`), the in-workout Arnold chat, and the Jinja prompts are deleted. Mid-workout questions go to the `trainer-workout-qa` skill.
- The caretaker deploy on the Mac mini is retired. Production migrations are no longer automatic: run `npm run cli -w @personal-trainer/db -- migrate --prod` before deploying a change that needs them. Migrations are now tracked in `schema_migrations` instead of re-running every file.
- Exercise names are mapped to the catalog by exact (case- and whitespace-insensitive) match. The old fuzzy canonicalization is replaced by `validate_plan` warnings that suggest the closest catalog names, since Claude can act on them.
- The Python-only extras are gone: filesystem and recipe importers, Apple Notes publishing, and the wger catalog builder. The catalog JSON is kept as static data.
- The recipe module still calls OpenAI directly and stays unmigrated (see 0002).
