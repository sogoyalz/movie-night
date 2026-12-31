import asyncio
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
from weakref import WeakKeyDictionary

import anyio
from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from starlette.concurrency import run_in_threadpool

from app.core.config import settings

engine_kwargs = {
    "future": True,
    "echo": False,
    "pool_pre_ping": True,
}

if settings.DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

if settings.DATABASE_URL.startswith("postgresql"):
    engine_kwargs.update(pool_size=3, max_overflow=2, pool_recycle=300)
    engine_kwargs["connect_args"] = {"connect_timeout": 10, "prepare_threshold": None}

engine = create_engine(
    settings.DATABASE_URL,
    **engine_kwargs,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    future=True,
)

# Install lease fencing in API, workers and supported ORM maintenance CLIs.
from app.services import job_fencing as _job_fencing  # noqa: E402,F401


# One place per pooled connection. The fallbacks are SQLAlchemy's own defaults.
CAPACITY = engine_kwargs.get("pool_size", 5) + engine_kwargs.get("max_overflow", 10)
SLOT_WAIT_SECONDS = 10
_slots: WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = WeakKeyDictionary()


async def _take_slot() -> Callable[[], None]:
    """Queue for a connection without occupying a worker thread.

    A request needs a thread several times: to sign in, to run, to finish. If
    every thread were blocked waiting for a connection, the requests holding
    those connections could never finish and give them back.
    """
    loop = asyncio.get_running_loop()
    slots = _slots.setdefault(loop, asyncio.Semaphore(CAPACITY))
    try:
        async with asyncio.timeout(SLOT_WAIT_SECONDS):
            await slots.acquire()
    except TimeoutError:
        raise HTTPException(503, "The site is busy; try again in a moment", headers={"Retry-After": "2"}) from None
    return lambda: loop.call_soon_threadsafe(slots.release)


@asynccontextmanager
async def connection_slot():
    """Hold a place for database work done outside get_db's session lifetime."""
    give_back = await _take_slot()
    try:
        yield
    finally:
        give_back()


def release_connection(db: Session) -> None:
    """Finish with the database early, before waiting on anything else.

    Using the session again afterwards needs a new connection_slot().
    """
    give_back = db.info.pop("give_back_slot", None)
    try:
        db.close()
    finally:
        if give_back:
            give_back()


async def get_db() -> AsyncGenerator[Session, None]:
    give_back = await _take_slot()
    db = SessionLocal()
    db.info["give_back_slot"] = give_back
    try:
        yield db
    finally:
        # Also when the visitor has left: the connection must still go back.
        with anyio.CancelScope(shield=True):
            await run_in_threadpool(release_connection, db)


if settings.DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA busy_timeout=5000")
