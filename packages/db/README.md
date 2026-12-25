# Database

SQL migrations for the shared PostgreSQL schema and a CLI to apply them and to
copy trainer data between the local and production databases.

## Configuration

Create `packages/db/.env.local`:

```bash
DATABASE_URL=postgresql://personal_trainer:personal_trainer@localhost:5432/personal_trainer
PRODUCTION_DATABASE_URL=<neon-connection-string>
```

`DATABASE_URL` defaults to the Docker Compose database when unset.

## Migrations

Migrations live in `migrations/` as numbered `.sql` files. The CLI applies the
ones not yet recorded in the `schema_migrations` table, each in its own
transaction. Add new changes as a new file; never edit an applied one.

```bash
npm run migrate -w @personal-trainer/db                  # local
npm run cli -w @personal-trainer/db -- migrate --prod    # production
```

Production migrations are manual: run them before deploying code that needs them.

## Sync

Replace one database's trainer tables (`workspaces`, `athlete_profiles`,
`check_ins`, `workout_plans`, `exercise_images`) with the other's, in one transaction. Both databases must be on the latest migration:

```bash
npm run cli -w @personal-trainer/db -- sync pull-prod    # production → local
npm run cli -w @personal-trainer/db -- sync push-prod    # local → production
```

## Tests

```bash
npm run test -w @personal-trainer/db
```

Set `INTEGRATION_DATABASE_URL` to a PostgreSQL database to also run the
migration integration test (it works in a throwaway schema).
