"""Scaffold an API module in apps/api. Run from apps/api:

    uv run python ../../.claude/skills/api-module/scripts/scaffold_module.py <module_name>
"""

import re
import sys
from pathlib import Path


def main() -> None:
    if len(sys.argv) != 2 or not re.fullmatch(r"[a-z][a-z0-9_]*", sys.argv[1]):
        raise SystemExit("usage: scaffold_module.py <module_name>  (snake_case, e.g. foods)")
    name = sys.argv[1]

    api_dir = Path.cwd()
    if not (api_dir / "app" / "modules").is_dir():
        raise SystemExit("Run this from apps/api (app/modules was not found here).")

    module_dir = api_dir / "app" / "modules" / name
    test_file = api_dir / "tests" / f"test_{name}.py"
    if module_dir.exists() or test_file.exists():
        raise SystemExit(f"{name} already exists. Nothing was changed.")

    singular = name[:-1] if name.endswith("s") else name
    cls = "".join(part.capitalize() for part in singular.split("_"))
    slug = name.replace("_", "-")
    camel = "".join(part.capitalize() for part in name.split("_"))

    files = {
        module_dir / "__init__.py": "",
        module_dir / "models.py": f'''import uuid

from sqlalchemy import ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin


class {cls}(TimestampMixin, Base):
    __tablename__ = "{singular}"

    # The id is generated on the device, so a retried request cannot duplicate.
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("user.id", ondelete="CASCADE"), index=True
    )
''',
        module_dir / "schemas.py": f'''import uuid

from pydantic import BaseModel, ConfigDict


class {cls}In(BaseModel):
    pass


class {cls}Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
''',
        module_dir / "service.py": f'''import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.{name}.models import {cls}
from app.modules.{name}.schemas import {cls}In


async def list_{name}(session: AsyncSession, owner_id: uuid.UUID) -> list[{cls}]:
    result = await session.scalars(select({cls}).where({cls}.user_id == owner_id))
    return list(result)


async def put_{singular}(
    session: AsyncSession, owner_id: uuid.UUID, {singular}_id: uuid.UUID, data: {cls}In
) -> {cls}:
    """Create or replace a record. Safe to retry: the id comes from the client."""
    {singular} = await session.get({cls}, {singular}_id)
    if {singular} is not None and {singular}.user_id != owner_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if {singular} is None:
        {singular} = {cls}(id={singular}_id, user_id=owner_id)
        session.add({singular})
    for field, value in data.model_dump().items():
        setattr({singular}, field, value)
    await session.commit()
    return {singular}
''',
        module_dir / "router.py": f'''import uuid

from fastapi import APIRouter

from app.core.db import SessionDep
from app.modules.{name} import service
from app.modules.{name}.schemas import {cls}In, {cls}Out
from app.modules.users.service import CurrentUser

me_router = APIRouter(prefix="/me/{slug}", tags=["{slug}"])


@me_router.get("", operation_id="listMy{camel}")
async def list_my_{name}(user: CurrentUser, session: SessionDep) -> list[{cls}Out]:
    items = await service.list_{name}(session, owner_id=user.id)
    return [{cls}Out.model_validate(item) for item in items]


@me_router.put("/{{{singular}_id}}", operation_id="put{cls}")
async def put_{singular}(
    {singular}_id: uuid.UUID, data: {cls}In, user: CurrentUser, session: SessionDep
) -> {cls}Out:
    item = await service.put_{singular}(session, user.id, {singular}_id, data)
    return {cls}Out.model_validate(item)
''',
        test_file: f'''import uuid

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.{name} import service
from app.modules.{name}.schemas import {cls}In
from app.modules.users.models import User


async def test_put_is_idempotent_and_lists_only_own(client: AsyncClient) -> None:
    {singular}_id = str(uuid.uuid4())
    first = await client.put(f"/v1/me/{slug}/{{{singular}_id}}", json={{}})
    second = await client.put(f"/v1/me/{slug}/{{{singular}_id}}", json={{}})
    assert first.status_code == 200
    assert second.json()["id"] == {singular}_id

    listed = await client.get("/v1/me/{slug}")
    assert [item["id"] for item in listed.json()] == [{singular}_id]


async def test_cannot_overwrite_someone_elses_record(session: AsyncSession) -> None:
    owner = User(auth_subject="firebase-uid-owner")
    other = User(auth_subject="firebase-uid-other")
    session.add_all([owner, other])
    await session.commit()

    {singular}_id = uuid.uuid4()
    await service.put_{singular}(session, owner.id, {singular}_id, {cls}In())

    try:
        await service.put_{singular}(session, other.id, {singular}_id, {cls}In())
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 404
    else:
        raise AssertionError("expected 404")
''',
    }

    for path, content in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")
        print(f"created {path.relative_to(api_dir)}")

    print(
        f"""
Add these two lines by hand:

  app/models.py:
    from app.modules.{name} import models as {name}_models  # noqa: F401

  app/main.py (inside create_app):
    from app.modules.{name}.router import me_router as {name}_router
    v1.include_router({name}_router)

Then fill in the fields and follow the api-migration skill."""
    )


if __name__ == "__main__":
    main()
