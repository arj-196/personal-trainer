# Shared package

Plan validation, the exercise catalog, and workout types used by the web app.

## Exercise catalog

- `src/exercise-catalog.json`: wger exercises. These win when both catalogs name one.
- `src/free-exercise-catalog.json`: generated from [free-exercise-db](https://github.com/yuhonas/free-exercise-db); don't edit it. Rebuild with:

  ```bash
  npm run import-catalog -w @personal-trainer/shared -- --ref <commit-sha>
  ```

- `src/exercise-aliases.json`: common names mapped to the catalog entry that shows the same movement.

## Tests

```bash
npm run test -w @personal-trainer/shared
```
