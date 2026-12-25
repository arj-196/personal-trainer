# Personal Trainer Monorepo

Personal Trainer keeps an athlete's profile, check-ins, and Workout Plans in
PostgreSQL and runs the workouts on a phone-first web app. Claude does the
coaching — plan creation, Arnold + Dr Mike reviews, check-ins — through the
web app's MCP endpoint.

## Layout

- `app_web/`: Next.js web app and the trainer MCP endpoint.
- `packages/shared/`: plan validation, exercise catalog, and shared TypeScript types.
- `packages/db/`: SQL migrations and the database CLI.
- `.claude/`: coaching skills and reviewer agents.

Docs:

- [`docs/claude-coach.md`](./docs/claude-coach.md): coaching workflows and Claude setup
- [`app_web/README.md`](./app_web/README.md)
- [`packages/shared/README.md`](./packages/shared/README.md)
- [`packages/db/README.md`](./packages/db/README.md)

## Local Setup

```bash
npm install
make db-up db-setup
make dev-web
```

- Web app: `http://localhost:3000`
- PostgreSQL: `localhost:5432`

`make start` also pulls production data into the local database first.
`make stop` destroys the local database volume.

## Production

- Web app and MCP endpoint: Vercel
- Database: Neon Postgres
