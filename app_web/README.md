# Web App

The web app is the authenticated interface for managing Personal Trainer data stored in PostgreSQL.

## Features

- shared username/password login backed by env vars and a signed session cookie
- create `Workspace` records
- edit the single current `Athlete Profile` for a workspace
- create and edit `Check-in` records after a current workout plan exists
- create new check-ins with server-generated UUIDs when no existing check-in id is submitted
- view the current `Workout Plan` and run its workout days with timers and audio cues
- serve the trainer MCP endpoint that Claude uses to read data and publish plans
- run the Jeff the Cook recipe workflow
- save and delete recipe snapshots in PostgreSQL
- emit module-scoped server logs such as `app_web.server.workspaces` and `app_web.mcp.tools`

## Trainer Workflow

1. Create a workspace.
2. Complete the athlete profile.
3. Ask Claude for a plan (see [`docs/claude-coach.md`](../docs/claude-coach.md)); it appears here once you approve it.
4. Check in after training, in the app or with Claude, to inform the next plan.

## Trainer MCP endpoint

`app/api/mcp/route.ts` serves a stateless Streamable HTTP MCP server
(`mcp-handler`) at `/api/mcp`. It skips the cookie login in `proxy.ts` and
instead requires `Authorization: Bearer <TRAINER_MCP_KEY>`. Tools live in
`src/lib/server/mcp/tools.ts`; plan validation and the exercise catalog come
from `@personal-trainer/shared`.

## Exercise images

`/api/exercise-images/<id>` serves images from the `exercise_images` table. A
catalog image is copied there the first time it is needed; generated images are
drawn by an OpenRouter model and used once approved. Code:
`src/lib/server/exercise-images.ts`; why: [ADR 0005](../docs/adr/0005-exercise-images-required.md).

## Environment

Required:

```bash
DATABASE_URL=postgresql://personal_trainer:personal_trainer@localhost:5432/personal_trainer
APP_USERNAME=coach
APP_PASSWORD=secret
APP_SESSION_SECRET=change-me
TRAINER_MCP_KEY=dev-mcp-key
```

Optional, for generating exercise images:

```bash
OPENROUTER_API_KEY=<openrouter-key>
EXERCISE_IMAGE_MODEL=google/gemini-3.1-flash-image-preview   # default
```

The recipe module also needs `OPENAI_API_KEY`; it is unmaintained (see ADR 0002).

## Development

From the repo root:

```bash
npm install
make db-up db-setup
make dev-web
```

## Tests

```bash
npm run test -w personal-trainer-frontend
```

Set `INTEGRATION_DATABASE_URL` to a migrated database to also run the MCP
integration test, which drives the endpoint with a real MCP client.

## Build

```bash
npm run build -w personal-trainer-frontend
```

## Production

Deploy the Next.js app to Vercel and point it at Neon Postgres.

Required Vercel environment variables:

```bash
DATABASE_URL=<neon-connection-string>
APP_USERNAME=<shared-username>
APP_PASSWORD=<shared-password>
APP_SESSION_SECRET=<long-random-secret>
TRAINER_MCP_KEY=<long-random-secret>
```

## Notes

- Plans are created in Claude and published through the MCP endpoint. The web
  app's only LLM call for training is generating exercise images.
- Vercel Blob is no longer used for trainer or recipe persistence.
