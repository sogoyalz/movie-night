"""Wake open room pages as soon as something in their room is saved.

Signals only say "look again". The database stays the source of truth, so a
missed signal (another process, a deleted account) only costs one recheck.
"""
import asyncio
from collections import Counter
from contextlib import contextmanager
from threading import Lock
from sqlalchemy import event
from sqlalchemy.orm import Session

HOLD_SECONDS = 20  # Below the site proxy's 30-second limit.
RECHECK_SECONDS = 3
MAX_WAITERS = 500
MAX_PER_PERSON = 4

_lock = Lock()
_waiters: dict[str, set] = {}
_people: Counter = Counter()


@contextmanager
def waiting(room_id: str, account_id: int):
    """Yield an event set on every change, or None when too many pages wait."""
    entry = (asyncio.get_running_loop(), asyncio.Event())
    with _lock:
        admitted = _people[account_id] < MAX_PER_PERSON and _people.total() < MAX_WAITERS
        if admitted:
            _people[account_id] += 1
            _waiters.setdefault(room_id, set()).add(entry)
    try:
        yield entry[1] if admitted else None
    finally:
        if admitted:
            with _lock:
                _people[account_id] -= 1
                if not _people[account_id]:
                    del _people[account_id]
                _waiters[room_id].discard(entry)
                if not _waiters[room_id]:
                    del _waiters[room_id]


def touch(db: Session, room_id: str):
    """Announce this room once the current transaction is committed."""
    db.info.setdefault('touched_rooms', set()).add(room_id)


def wake(room_id: str):
    with _lock:
        entries = list(_waiters.get(room_id, ()))
    for loop, signal in entries:
        try:
            loop.call_soon_threadsafe(signal.set)
        except RuntimeError:
            pass  # That server loop has already stopped.


@event.listens_for(Session, 'after_commit')
def _announce(db):
    for room_id in db.info.pop('touched_rooms', ()):
        wake(room_id)


@event.listens_for(Session, 'after_rollback')
def _forget(db):
    db.info.pop('touched_rooms', None)
