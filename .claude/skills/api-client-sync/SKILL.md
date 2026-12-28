---
name: api-client-sync
description: Regenerate the TypeScript API client after the FastAPI routes or schemas change, and find what the change breaks in the mobile app. Use after editing any router.py or schemas.py, when the Stop hook reports a stale client, or when asked what an API change would break.
paths:
  - "apps/api/app/**/router.py"
  - "apps/api/app/**/schemas.py"
  - "packages/api-client/**"
---

# Sync the API client

`packages/api-client` holds two generated files: `openapi.json`, exported from
the FastAPI app without starting a server, and `src/generated/schema.ts`,
produced from it by openapi-typescript. Both are committed. Neither is edited by hand.

## Steps

Run from the repo root.

```bash
pnpm client:check        # exits 1 and names the stale files, changes nothing
pnpm client:generate     # rewrites both files
git diff -- packages/api-client/openapi.json
pnpm mobile:typecheck
```

1. If `client:check` says the client is up to date, there is nothing to do.
2. Read the diff of `openapi.json`. It is the exact change to the contract.
3. Classify each change.

   | Change | Kind |
   | --- | --- |
   | Path, operation id or field removed or renamed | breaking |
   | Request field became required | breaking |
   | Response field became nullable, or changed type | breaking |
   | Status code changed | breaking |
   | New path, new optional request field, new response field | additive |

4. `pnpm mobile:typecheck` shows where the app no longer matches. Fix the app at
   those places; do not loosen types with `any` or casts to make it compile.

## Breaking changes

Until the app is in the stores, a breaking change costs only the fix in
`apps/mobile`. After release it breaks app versions already on phones, because
users update slowly. From then on: add the new field or endpoint, move the app
to it, and remove the old one only when old app versions are gone. Say which
situation applies when you report a breaking change.

## Gotchas

- `uv` error: the API does not import. Run `uv run pytest -q` in `apps/api` and
  fix that first.
- Odd or duplicated names in `schema.ts`: a route is missing `operation_id`, or
  two Pydantic models share a class name. Fix it in the API.
- `openapi-typescript` warns about its TypeScript peer version. It is a warning,
  and generation still works.

Commit the regenerated files in the same commit as the API change.
