# API (FastAPI)

Python 3.13, FastAPI, SQLAlchemy 2 async, Alembic, PostgreSQL, Pydantic v2.
Dependencies through `uv`. Run commands from `apps/api`.

```bash
uv sync                               # install
uv run fastapi dev app/main.py        # dev server, docs at /docs
uv run pytest -q                      # tests (SQLite in memory, no Docker needed)
uv run ruff check . && uv run ruff format .
uv run alembic upgrade head           # needs PostgreSQL: `pnpm db:up` at the repo root
```

## Structure

```
app/
  main.py            create_app(): every router is included here under /v1
  models.py          imports every models module so Alembic sees all tables
  core/
    config.py        Settings from environment (.env)
    db.py            engine, SessionDep, Base, TimestampMixin
    security.py      Token verification (Firebase ID tokens from S1-1), TokenClaims
    access.py        can_read / require_read / can_write: the only access checks
  modules/<name>/
    models.py        SQLAlchemy models
    schemas.py       Pydantic models: XxxIn, XxxUpdate, XxxOut
    service.py       business logic, takes an AsyncSession, raises HTTPException
    router.py        thin routes: parse, call the service, return a schema
tests/               one test file per module, plus conftest.py fixtures
alembic/versions/    migrations
```

Create a module with the `api-module` skill. It scaffolds all four files and a test.

## Conventions

- **Routes are thin.** A route validates input, resolves `CurrentUser` and
  `SessionDep`, calls one service function and returns a schema. No queries in routers.
- **Access goes through `app/core/access.py`.** Owner routes live under
  `/me/...` and use the current user's id. Coach routes live under
  `/clients/{client_id}/...` and call `require_read(session, user.id, client_id, Scope.X)`
  first. Both call the same service function with an `owner_id`.
- **404 for missing permission**, never 403.
- **Every route has `operation_id`** in camelCase (`getMe`, `putMeal`). It names
  the function in the generated TypeScript client. Renaming one is a breaking change.
- **Schemas, not ORM objects, cross the API boundary.** Return type annotations
  are the response model.
- **Ids come from the client.** Create with `PUT /resource/{id}`; the handler is
  an upsert scoped to the owner, so retries are safe.
- **Time.** Store instants as timezone-aware UTC (`DateTime(timezone=True)`).
  Anything grouped by day also stores `local_date`, sent by the client.
- **Money-like numbers.** KBJU and weights are `Numeric`, not float, in the database.
- **Queries.** SQLAlchemy 2 style only: `select()`, `session.scalar()`,
  `session.scalars()`. Load relationships explicitly (`selectinload`); lazy
  loading does not work with async sessions.
- **Async all the way.** No blocking I/O in request handlers. HTTP calls use `httpx.AsyncClient`.
- **Dev sign-in.** Bearer `dev:<subject>` signs in as `dev|<subject>` only when
  `ENVIRONMENT=local` and no auth provider is configured; anywhere else it is a 401.
  Leave `FIREBASE_PROJECT_ID` empty in `.env` to use it.
- **Settings** come from `get_settings()`. Never read `os.environ` directly. New
  variables are added to `Settings` and to `.env.example`.

## Migrations

Use the `api-migration` skill. In short: change the models, import a new models
module in `app/models.py`, autogenerate, then read the migration before running
it. A committed migration is never edited; write a new one.

## Tests

- `tests/conftest.py` gives `client` (httpx against the app, auth and database
  overridden), `session`, and `claims`. Override the `claims` fixture in a test
  module to act as another user.
- Every service function has a test. Every coach-facing route has three: the
  owner can, a coach with an active relationship and scope can, a stranger gets 404.
- Tests run on SQLite, so anything PostgreSQL-specific needs a note in the test
  and a check against real PostgreSQL before merging.

## After changing the API surface

Run `pnpm client:generate` at the repo root and commit `packages/api-client`
with the API change. The Stop hook fails the turn when the client is stale.
