---
name: feature-slice
description: Build one feature end to end across the API, the generated client and the mobile app, orchestrating the planner, engineer and reviewer agents. Use when asked to implement a feature from docs/architecture.md, such as invites, meal logging, photos, targets, statistics or body metrics.
argument-hint: "[backlog task id or feature name]"
---

# Feature slice

Build `$ARGUMENTS` as one vertical slice. You, in the main session, are the
orchestrator: subagents cannot start other subagents, and they cannot talk to
each other. Everything they need goes into the prompt you write them, and you
read only their reports.

```
planner -> (user approves) -> api-engineer -> api-reviewer -> mobile-engineer -> mobile-reviewer -> verify
```

## 0. Task

If `$ARGUMENTS` is a backlog id such as `S2-3`, read the task in
`docs/backlog/sprint-N.md`. Stop and tell the user if a task it depends on is not
`done` in `docs/backlog/README.md` or an owner prerequisite of the sprint is
missing. Work on a branch `task/<id>-<short-name>`, and set the status to
`in progress`.

## 1. Plan

Delegate to `planner` with the task text (or the feature name) and anything the
user said about it.
Show the plan to the user and wait for approval before any code is written,
unless the user said to go ahead without it. If the plan reports the feature is
out of MVP, stop and ask.

## 2. API

Delegate to `api-engineer`. Paste the approved plan sections Data, API, Files
(API part) and Tests into the prompt; it has no other context.

Then delegate to `api-reviewer` with the plan, not with the engineer's summary.
Send the findings back to `api-engineer` to fix. At most two review rounds: if
findings remain after the second, show them to the user. Never move on with an
open access-control finding.

The engineer regenerates the client (`api-client-sync`) and reports each change
as additive or breaking. A breaking change to an endpoint the app already uses
needs the user's decision before step 3.

## 3. Mobile

Delegate to `mobile-engineer` with the plan sections Mobile, Files (mobile part)
and Tests, the endpoints as built, and the screens with their Figma node ids
from `docs/design.md`. Then `mobile-reviewer` with the plan; it compares each
screen with its Figma frame. Same two-round limit.

## 4. Test, verify and report

Run `pnpm verify`, then the mandatory test in "Testing before a pull request"
(CLAUDE.md): migration down and up, the API running the new code, and the app
itself in the built-in browser, flow by flow, with screenshots compared to Figma.
No pull request is opened before this passes. Go through the task's "Done when"
lines one by one and say for each how it was checked. Update `docs/architecture.md`:
mark new tables as implemented and record any decision that changed. Set the task
to `in review` in `docs/backlog/README.md` with the PR, `done` once merged.

Tell the user what now works for the client and for the coach, what was tested and
how, and what still needs a hand check on the phone (native-only behaviour). List
the taps to walk through.

## Rules

- API before mobile, always: the app is written against the generated client.
- Run two engineers in parallel only for tasks that share no file, for example
  two independent API modules. Never two agents on the same file.
- If an engineer stops and reports a blocker, do not send it back with "try
  again". Decide, or ask the user, then give it the missing piece.
- A change inside one project with a few files does not need this skill: use
  that project's engineer, then its reviewer.

## Gotchas

- Subagents do not see this conversation. A prompt like "implement the plan"
  without the plan pasted in produces a guess.
- A reviewer that is given the engineer's own summary tends to agree with it.
  Give it the plan and let it read the diff.
- Inline `python -c` and `ls` outside the worktree are refused in a non-interactive run. Put a
  script in the scratchpad and run it with `uv run --directory apps/api python -I <script> <args>`.
- With `pnpm stack:up` not allowed, check new endpoints over HTTP with a scratchpad script: create
  a scratch database on the local PostgreSQL, `Base.metadata.create_all`, start
  `uvicorn app.main:app` on a spare port with `DATABASE_URL`, `ENVIRONMENT=local` and an empty
  `FIREBASE_PROJECT_ID`, call it with `dev:<name>` tokens, then drop the database.
- In a scratch script, insert a `coaching_relationship` through the ORM model and `SessionFactory`,
  not raw SQL: asyncpg does not take a Python list for the `scopes` column in a text statement.
- Headless agents cannot open Figma. The orchestrator saves the frames as PNGs (Figma connector
  `get_screenshot`) next to screenshots of the app, and the engineer opens both with Read; after a
  merge with a design pass, take the side-by-side again.
