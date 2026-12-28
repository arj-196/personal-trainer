# Shared package

Plan validation, the exercise catalog, and workout types used by the web app.

## Exercise catalog

- `src/exercise-catalog.json`: wger exercises. These win when both catalogs name one.
- `src/free-exercise-catalog.json`: generated from [free-exercise-db](https://github.com/yuhonas/free-exercise-db); don't edit it. Rebuild with:

  ```bash
  npm run import-catalog -w @personal-trainer/shared -- --ref <commit-sha>
  ```

- `src/exercise-image-replacements.json`: working photos for wger entries whose own is dead or over the 4 MB limit; `null` drops the entry.
- `src/exercise-aliases.json`: common names mapped to the catalog entry that shows the same movement.

## Tests

```bash
npm run test -w @personal-trainer/shared
```
