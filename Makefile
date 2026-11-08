.PHONY: start stop download-from-prod \
	test test-shared test-web test-db dev-web \
	db-up db-setup db-down db-destroy

DB_CLI = npm run cli -w @personal-trainer/db --

start: db-up db-setup download-from-prod dev-web

stop: db-destroy

download-from-prod:
	$(DB_CLI) sync pull-prod

# Tests
test:
	npm run test --workspaces --if-present

test-shared:
	npm run test -w @personal-trainer/shared

test-web:
	npm run test -w personal-trainer-frontend

test-db:
	npm run test -w @personal-trainer/db

# Dev
dev-web:
	npm run dev -w personal-trainer-frontend

# Database
db-up:
	docker compose up -d --wait

db-setup:
	$(DB_CLI) migrate

db-down:
	docker compose down

db-destroy:
	docker compose down -v
