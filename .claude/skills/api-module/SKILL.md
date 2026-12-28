---
name: api-module
description: Add a backend module to apps/api with models, schemas, service, router and tests in the project's layout. Use when creating a new API resource or domain area such as invites, foods, meals, targets, metrics or comments.
argument-hint: "[module_name]"
paths:
  - "apps/api/**"
---

# New API module

## 1. Scaffold

```bash
cd apps/api
uv run python ../../.claude/skills/api-module/scripts/scaffold_module.py <module_name>
```

`<module_name>` is snake_case and plural for a resource (`foods`, `meals`,
`body_metrics`). The script creates `app/modules/<name>/` with `models.py`,
`schemas.py`, `service.py`, `router.py`, a test file, and prints the two lines
to add by hand. It refuses to overwrite an existing module.

## 2. Register

- `app/models.py`: import the new models module, so Alembic sees the tables.
- `app/main.py`: include the router in `v1`.

## 3. Fill it in, in this order

**models.py.** Client data has `user_id` with a foreign key to `user.id`,
`ondelete="CASCADE"`, indexed. Never a coach column. Use `Uuid`,
`DateTime(timezone=True)`, `Numeric` for KBJU and weights, and add `local_date`
(`Date`) to anything grouped by day, with an index on `(user_id, local_date)`.

**schemas.py.** `XxxIn` for create, `XxxUpdate` with every field optional,
`XxxOut` with `model_config = ConfigDict(from_attributes=True)`. Constrain input
with `Field` (lengths, `ge`, `le`): the schema is the validation.

**service.py.** Functions take `session: AsyncSession` and an explicit
`owner_id`, never the request. Create is an upsert by client-supplied id,
scoped to the owner:

```python
async def put_thing(session: AsyncSession, owner_id: uuid.UUID, thing_id: uuid.UUID, data: ThingIn) -> Thing:
    thing = await session.get(Thing, thing_id)
    if thing is not None and thing.user_id != owner_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    if thing is None:
        thing = Thing(id=thing_id, user_id=owner_id)
        session.add(thing)
    for field, value in data.model_dump().items():
        setattr(thing, field, value)
    await session.commit()
    return thing
```

**router.py.** Two routers when a coach reads the resource:

```python
me_router = APIRouter(prefix="/me/things", tags=["things"])
clients_router = APIRouter(prefix="/clients/{client_id}/things", tags=["things"])

@me_router.get("", operation_id="listMyThings")
async def list_my_things(user: CurrentUser, session: SessionDep) -> list[ThingOut]:
    return await service.list_things(session, owner_id=user.id)

@clients_router.get("", operation_id="listClientThings")
async def list_client_things(client_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> list[ThingOut]:
    await require_read(session, user.id, client_id, Scope.NUTRITION)
    return await service.list_things(session, owner_id=client_id)
```

Both call the same service function. The coach route calls `require_read` first.

## 4. Migration

Follow the `api-migration` skill.

## 5. Tests

In `tests/test_<name>.py`:

- each service function, including the "belongs to someone else" case
- for each coach route: the owner can, a coach with an active relationship and
  the scope can, a stranger gets 404, a coach without the scope gets 404

To act as another user in a test module, override the `claims` fixture.

## 6. Finish

```bash
uv run ruff check . && uv run pytest -q
cd ../.. && pnpm client:generate
```

## Gotchas

- `scripts/scaffold_module.py` refuses to overwrite an existing module. That is
  intended: extend the module by hand instead of deleting it to re-scaffold.
- A router that is not added in `app/main.py` passes its own tests only if they
  build the app the same way. Check `/docs` lists the new routes.
- Add the router import in `app/main.py` and its `include_router` in one edit. Two edits
  let the post-edit formatter drop the import as unused in between.
- Tests run on SQLite: datetimes come back naive and `FOR UPDATE` is ignored, so neither a
  Python-side `onupdate` nor a row lock is proven by them. Set `updated_at` explicitly when only
  child rows change, and check locking against the local PostgreSQL.
- Search ranking cannot be judged on a handful of test rows. Load the real catalogue on
  PostgreSQL and try short words («сир», «рис», «молоко») before calling it done: substring
  match put «Арахіс сирий» above every cheese.
- Idempotent-PUT tests cannot compare `updated_at` between two responses: the first carries the
  in-memory aware datetime, the second is read back from SQLite as naive. Compare the other
  fields and read `updated_at` from the database before and after.
- To DELETE and then INSERT a row under a unique constraint in one request, `await
  session.flush()` after `session.delete(...)`; the unit of work otherwise INSERTs first.
- To check PostgreSQL-only behaviour without touching the owner's data, run a scratchpad script
  that creates a scratch database on the local server, `Base.metadata.create_all`, calls the
  service and drops it. With `python -I` the script adds `apps/api` to `sys.path` itself.
- A scratch script run with `python -I` must `sys.path.insert(0, '<abs>/apps/api')` before
  `from app...`.
- An "access is lost" test starts with an active relationship and a 200, then ends it through the
  API (`DELETE /v1/me/coach`). A row inserted as `ended` proves only the status check.
- A record that copies a date from its parent (a meal comment's `local_date`) must follow the parent
  when the parent's date changes: update it in the parent's write, in the same transaction, and
  test the move.
- A text field that only trims its ends lets a NUL character through; SQLite stores it and
  PostgreSQL answers 500. Reject `\x00` in the schema.
- Adding a required field to `DayOut` (or any shared response) breaks `mobile:typecheck` in test
  fixtures that build the type by hand; list those fixtures for the mobile engineer.
- In `app/main.py` the import and the `include_router` line must land in one tool call (one `Write`
  of the file). Two `Edit`s, import first, lose the import to the lint hook.
