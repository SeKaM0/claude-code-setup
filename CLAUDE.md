# Fitness Coach App

Mobile app where a client logs meals (with KBJU), weight and measurements, and
their coach follows progress, sets targets and comments. Product scope, data
model and API conventions are in @docs/architecture.md.

## Layout

| Path | What | Instructions |
| --- | --- | --- |
| `apps/mobile` | Expo SDK 58 app (React Native, Expo Router, TypeScript) | `apps/mobile/CLAUDE.md` |
| `apps/api` | FastAPI backend (SQLAlchemy 2 async, Alembic, PostgreSQL) | `apps/api/CLAUDE.md` |
| `packages/api-client` | TypeScript client generated from the API's OpenAPI schema | generated, never edited by hand |
| `infra` | docker-compose: PostgreSQL, RustFS (S3-compatible photo storage), and the API and worker under the `api` profile; `infra/pilot` and `infra/production` the runbooks (Render, `render.yaml` in the root), `infra/backup` the database backup image | |
| `docs/architecture.md` | Scope, data model, conventions, plan | |
| `docs/design.md` | Figma file, screen and component map, design rules, tokens | |
| `docs/backlog` | Sprints and tasks for the MVP, their status and the definition of done | |
| `docs/store` | Store listings, privacy forms and submission steps (S7-6) | |

Read the project's own CLAUDE.md before changing code in `apps/mobile` or `apps/api`.

## Commands

Run from the repo root. Start Claude Code from the repo root too, so the hooks,
agents and skills in `.claude/` apply.

```bash
pnpm run doctor           # check this machine: tools, Docker, ports, .env files
pnpm install              # JS dependencies for the whole workspace
pnpm stack:up             # PostgreSQL + API in Docker, migrations applied, API on :8000
pnpm stack:down           # stop it (stack:logs follows the API log)
pnpm db:up                # only PostgreSQL in Docker, when you run the API with api:dev
pnpm api:migrate          # apply migrations
pnpm api:dev              # API on http://localhost:8000, docs at /docs
pnpm mobile               # Expo dev server
pnpm client:generate      # regenerate packages/api-client from the API
pnpm verify               # every check; `pnpm verify api` or `pnpm verify mobile client` to narrow
```

Package managers: `pnpm` for JS, `npx expo install <pkg>` for anything added to
`apps/mobile`, `uv add <pkg>` in `apps/api`. Never npm, yarn or pip.

## Rules that hold everywhere

- **Ownership.** Client data belongs to the client (`user_id`). A coach reads it
  only through an active coaching relationship, checked in `apps/api/app/core/access.py`.
  Never add a coach column to a table of client data, and never check access anywhere else.
- **The API is the contract.** Change the API first, run `pnpm client:generate`,
  then fix the mobile app against the new types. The generated client is the only
  way the app talks to the API.
- **Stay in MVP scope.** `docs/architecture.md` lists what is in and out. When a
  task needs something outside it, say so and ask before building it.
- **Work comes from the backlog.** Tasks live in `docs/backlog` with ids like
  `S2-3`. Take a task only when its dependencies are done, and update its status
  in `docs/backlog/README.md` in the same change.
- **A feature is a vertical slice**: migration, service, routes, tests, generated
  client, data hook, screen. Use the `feature-slice` skill.
- **The design is the UI reference.** Every screen has a Figma frame listed in
  `docs/design.md`; build it from the frame with tokens from `apps/mobile/src/theme`.
- **Motion is part of the UI.** Nothing the user changes snaps: a switch, tab, chip, chosen day,
  progress bar, swapped content or new screen moves with the kit's motion (`docs/design.md`,
  "Motion and effects"; tokens in `apps/mobile/src/theme/motion.ts`, Reduce Motion respected).
  A new component or screen that changes state without it is not done. Asked for by the owner.
- **Tests come with the code.** Every API service function and every access rule
  has a test. `pnpm verify` passing is required, but it is not "done".
- **Nothing goes to a pull request untested.** Before opening (or pushing to) a PR,
  run what you built and walk through it as a user would, as described in
  "Testing before a pull request" below. A PR without that test, or with a step
  that failed, is not opened: fix it first, or say plainly what could not be tested and why.

## Testing before a pull request

Mandatory for every change that a user can see or that changes the API. Unit tests and
`pnpm verify` prove the code compiles and the rules hold; this proves the feature works.

1. **Checks.** `pnpm verify` is all `ok` (a `skipped` check is not a pass).
2. **Database.** A new migration is applied on the local PostgreSQL, then
   `alembic check`, `downgrade -1` and `upgrade head` again (`api-migration` skill).
3. **API running the new code.** `pnpm stack:up` rebuilds the container. Call each new or
   changed endpoint once against it (`/docs` or `curl`) with a valid and an invalid body.
4. **The app, end to end.** Start `pnpm mobile` and open every changed screen in the
   built-in browser at 390 x 844 (Expo web on http://localhost:8081):
   - walk the task's flow from its first screen to where it leads, tapping the real
     buttons, with valid input, then with each kind of invalid input;
   - check the loading, error and empty states the task names;
   - check that every state change moves (screenshots a few frames apart show it);
   - screenshot each screen and compare it with its Figma frame (`get_screenshot` of
     the node in `docs/design.md`), section by section. Fix differences, or list the
     ones kept on purpose.
   Signed-in screens on the web need development sign-in, which works only while the
   API has no Firebase project: `FIREBASE_PROJECT_ID= pnpm stack:up` for the test, then
   start it again with the project id. Restore whatever the owner was running.
5. **On the phone, when web cannot show it.** Native-only behaviour (deep links, the
   Firebase emails, password autofill, the keyboard, secure storage, the camera) is tested in Expo Go
   or a development build. Ask the owner to do the taps you cannot do, and list them.
6. **Write it down.** The PR description has a "Tested" section: each Done-when line of
   the task and how it was checked, the screenshots (app next to Figma), and what is
   left for a hand check on the device.

## Automation in this repo

- Hooks (`.claude/hooks`): the edited file is formatted and linted after each
  edit; generated files, lockfiles, `.env` and committed migrations are protected;
  before a turn ends, the checks for the projects you touched must pass.
- Agents (`.claude/agents`), six of them, on purpose:
  - `planner` (Opus, read-only): turns a request into a file-level plan.
  - `api-engineer`, `mobile-engineer` (Sonnet): implement an approved plan
    inside one project and stop after two identical failures.
  - `api-reviewer`, `mobile-reviewer` (Opus, read-only): review the diff against
    the plan with a fresh context.
  - `devops-engineer` (Sonnet): docker-compose, Dockerfile, CI, EAS and deploy;
    never product code. Takes the `infra` tasks in `docs/backlog`.
  The main session orchestrates: subagents cannot start other subagents. For a
  feature use the `feature-slice` skill; for a small change inside one project,
  use that engineer, then its reviewer. Add a new agent only when a role keeps
  recurring and does not fit these six; prefer a skill for knowledge and a hook
  for a rule that must always hold.
- Skills (`.claude/skills`): `feature-slice`, `verify`, `api-module`,
  `api-migration`, `api-client-sync`, `figma-screen`, `mobile-screen`,
  `mobile-data-hook`, `mobile-form`, `dev-env`. Each skill ends with a Gotchas section:
  when something breaks in a way the skill did not warn about, add it there.
- Usage: `pnpm claude:usage` shows how often each skill and agent ran
  (logged by a hook to `.claude/logs`, not committed).
- MCP (`.mcp.json`): `figma`, read-only use, for the design in `docs/design.md`.
  Authenticate once with `/mcp`.
