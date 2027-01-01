"""Password verification and revocable, opaque browser sessions."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from threading import Lock, BoundedSemaphore
from time import monotonic

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.models.account import Account, LoginSession
from app.models.movie_night import NightMember
from app.services.cache import ExpiringMap
from app.services.client_identity import client_identity, peer_identity
from app.services.devices import device_name
from app.services.redis_store import sliding_window_allow
from contextlib import contextmanager

COOKIE = "movie-session"
GUEST_COOKIE = "movie-guest"
GUEST_PATH = "/api/movie-nights"
SESSION_SECONDS = 7 * 24 * 60 * 60
passwords = PasswordHasher()
_password_slots = BoundedSemaphore(2)
_dummy_hash = passwords.hash(secrets.token_urlsafe(32))
_attempts = ExpiringMap(ttl_seconds=3600, max_entries=4096)
_attempt_lock = Lock()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def token_digest(token: str):
    return hashlib.sha256(token.encode()).hexdigest()


def require_same_origin(request: Request):
    origin = request.headers.get("origin")
    if origin not in settings.CORS_ORIGINS:
        raise HTTPException(403, "Request origin is not allowed")


def throttle_auth(request: Request, username: str):
    # Signed browser identity separates users behind the frontend proxy.
    # The username limit remains independent, including across new cookies.
    identity = client_identity(request)
    budgets = [(identity, 60, 3600), ('user:' + username.casefold(), 10, 600),
               ('peer:' + peer_identity(request), 300, 3600)]
    # Hash identities before storing keys. Production requires shared admission
    # and fails closed during Redis outages, including across API processes.
    if settings.is_production or settings.REDIS_URL.strip():
        for key, limit, seconds in budgets:
            try:
                allowed, retry = sliding_window_allow('auth:' + token_digest(key), limit, seconds, required=True)
            except RuntimeError:
                raise HTTPException(503, 'Sign-in is temporarily unavailable; try again shortly', headers={'Retry-After': '5'}) from None
            if not allowed:
                raise HTTPException(429, 'Too many authentication attempts; try again later', headers={'Retry-After': str(retry)})
        return
    timestamp = monotonic()
    with _attempt_lock:
        pending = {}
        for key, limit, seconds in budgets:
            key = token_digest(key)
            entries = [t for t in _attempts.get(key, []) if timestamp - t < seconds]
            if len(entries) >= limit:
                raise HTTPException(429, "Too many authentication attempts; try again later", headers={"Retry-After": str(max(1, int(seconds - (timestamp - entries[0])) + 1))})
            entries.append(timestamp)
            pending[key] = entries
        for key, entries in pending.items():
            _attempts[key] = entries


def verify_password(account: Account | None, password: str):
    try:
        with password_admission():
            valid = passwords.verify(account.password_hash if account else _dummy_hash, password)
    except (VerificationError, InvalidHashError):
        return False
    return bool(account and valid)


def create_session(db: Session, account: Account, request: Request, response: Response):
    old_token = request.cookies.get(COOKIE)
    if old_token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_digest(old_token)))
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now()))
    # Limit retained sessions per account.
    retained = list(db.scalars(select(LoginSession).where(LoginSession.account_id == account.id).order_by(LoginSession.expires_at.desc())))
    for expired in retained[9:]:
        db.delete(expired)
    token = secrets.token_urlsafe(32)
    session = LoginSession(token_hash=token_digest(token), account_id=account.id,
                           csrf_token=secrets.token_hex(32), expires_at=now() + timedelta(seconds=SESSION_SECONDS),
                           created_at=now(), device=device_name(request.headers.get("user-agent")))
    db.add(session)
    db.commit()
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                        secure=settings.is_production, samesite="strict", path="/api")
    response.headers["Cache-Control"] = "private, no-store"
    return auth_state(account, session)


def auth_state(account: Account, session: LoginSession) -> dict:
    return {"user": {"id": account.id, "username": account.username, "two_step": account.two_step_secret is not None}, "csrf_token": session.csrf_token}


def account_session(request: Request, db: Session) -> LoginSession | None:
    token = request.cookies.get(COOKIE, "")
    # A room guest's token never works as an account session.
    session = db.scalar(select(LoginSession).join(Account, Account.id == LoginSession.account_id)
        .where(LoginSession.token_hash == token_digest(token), Account.guest_until.is_(None))) if token else None
    return session if session and session.expires_at > now() else None


def signed_in(request: Request, db: Session) -> bool:
    return account_session(request, db) is not None


def current_session(request: Request, db: Session = Depends(get_db)) -> LoginSession:
    session = account_session(request, db)
    if session is None:
        raise HTTPException(401, "Sign in to use your watchlist")
    return check_write(request, session)


def check_write(request: Request, session: LoginSession) -> LoginSession:
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_same_origin(request)
        supplied_token = request.headers.get("x-csrf-token", "")
        # compare_digest(str, str) only supports ASCII. Reject malformed input
        # before comparing so arbitrary HTTP header bytes cannot produce a 500.
        if not supplied_token.isascii() or not hmac.compare_digest(supplied_token, session.csrf_token):
            raise HTTPException(403, "Invalid CSRF token; reload and try again")
        if settings.is_production:
            try:
                allowed, retry = sliding_window_allow('account-write:' + token_digest(str(session.account_id)), 120, 60, required=True)
            except RuntimeError:
                raise HTTPException(503, 'Account changes are temporarily unavailable', headers={'Retry-After':'5'}) from None
            if not allowed:
                raise HTTPException(429, 'Too many account changes; try again shortly', headers={'Retry-After':str(retry)})
    return session


def guest_session(request: Request, db: Session) -> tuple[LoginSession, NightMember] | None:
    """The room guest behind this browser, with the one room they may open."""
    token = request.cookies.get(GUEST_COOKIE, "")
    if not token:
        return None
    row = db.execute(select(LoginSession, NightMember).join(Account, Account.id == LoginSession.account_id)
        .join(NightMember, NightMember.account_id == Account.id)
        .where(LoginSession.token_hash == token_digest(token), LoginSession.expires_at > now(), Account.guest_until.is_not(None))).first()
    return (row[0], row[1]) if row else None


def room_access(room_id: str, request: Request, db: Session = Depends(get_db)) -> LoginSession:
    """A guest of this room, or a signed-in account. Membership is checked per room."""
    guest = guest_session(request, db)
    if guest and guest[1].room_id == room_id:
        return check_write(request, guest[0])
    try:
        return current_session(request, db)
    except HTTPException as error:
        if error.status_code != 401:
            raise
        raise HTTPException(401, "Sign in or open the invite link again to enter this room") from None


def hash_password(password: str):
    with password_admission():
        return passwords.hash(password)


@contextmanager
def password_admission():
    if not _password_slots.acquire(blocking=False):
        raise HTTPException(503, 'Sign-in is busy; try again shortly', headers={'Retry-After': '1'})
    try:
        yield
    finally:
        _password_slots.release()
