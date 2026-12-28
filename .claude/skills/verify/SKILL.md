---
name: verify
description: Run the repository's checks (ruff, pytest, generated client freshness, TypeScript, ESLint) and report the result. Use before saying work is done, before a commit, or when asked whether everything passes.
argument-hint: "[api|mobile|client|scripts]"
allowed-tools: Bash(pnpm verify *), Bash(pnpm verify)
---

# Verify

Run from the repo root:

```bash
pnpm verify $ARGUMENTS
```

With no argument it runs every check. `api`, `mobile`, `client` and `scripts` narrow it,
and several can be given.

| Check | What it runs | Area |
| --- | --- | --- |
| `api:lint` | `ruff check .` | api |
| `api:format` | `ruff format --check .` | api |
| `api:test` | `pytest -q -x` | api |
| `client:check` | regenerates the client to a temp folder and compares | api, client |
| `mobile:typecheck` | `tsc --noEmit` | mobile, client |
| `mobile:lint` | `eslint .` | mobile |
| `mobile:test` | `jest --ci` | mobile |
| `scripts:test` | `node --test scripts/doctor.test.mjs` | scripts |

Reading the result:

- `ok` passed.
- `skipped` means dependencies are not installed, so the check did not run. Say
  so. A skipped check is not a pass.
- `FAILED` prints the tool's output. Fix the cause, then re-run only the area
  that failed.

`client:check` failing means the API changed without regenerating the client:
run `pnpm client:generate`, then fix the type errors it reveals in `apps/mobile`.

Report the outcome as it is: which checks passed, which failed with the first
error of each, which were skipped. What these checks do not cover: migrations
against real PostgreSQL, and the app running on a device.

## Gotchas

- The Stop hook caches a signature of the working tree and skips checks when
  nothing changed since the last green run. A failing check is never cached.
- Without Docker, nothing here touches PostgreSQL. Green checks do not prove a
  migration; see `api-migration`.
