"""Codes from an authenticator app (RFC 6238): six digits that change every 30 seconds."""
import base64
import hashlib
import hmac
import secrets
from time import time
from urllib.parse import quote

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.account import Account

PERIOD, DIGITS = 30, 6


def available() -> bool:
    """Needs a real server key: with the sample one, a stolen database would give the codes away."""
    return not settings.is_production or (len(settings.SECRET_KEY) >= 32 and settings.SECRET_KEY != "change-me-in-production")


def _box() -> Fernet:
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b"two-step:" + settings.SECRET_KEY.encode()).digest()))


def seal(secret: str) -> str:
    return _box().encrypt(secret.encode()).decode()


def unseal(sealed: str) -> str:
    try:
        return _box().decrypt(sealed.encode()).decode()
    except InvalidToken:
        # The server key was replaced. The recovery code still works, because it turns two-step sign-in off.
        raise HTTPException(503, "Two-step sign-in is unavailable. Use your recovery code.") from None


def new_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode()


def setup_link(secret: str, username: str) -> str:
    return f"otpauth://totp/{quote(f'Movie Night:{username}')}?secret={secret}&issuer=Movie%20Night"


def code_at(secret: str, step: int) -> str:
    digest = hmac.new(base64.b32decode(secret), step.to_bytes(8, "big"), hashlib.sha1).digest()
    start = digest[-1] & 15
    return str((int.from_bytes(digest[start:start + 4], "big") & 0x7FFFFFFF) % 10 ** DIGITS).zfill(DIGITS)


def matching_step(secret: str, code: str) -> int | None:
    """Accepts the code before and after the current one, because phone clocks drift."""
    current = int(time()) // PERIOD
    found = None
    for step in (current - 1, current, current + 1):
        if hmac.compare_digest(code_at(secret, step), code):
            found = step
    return found


def spend_code(db: Session, account: Account, sealed: str, code: str) -> bool:
    """True once per code: a code that someone watched being typed cannot be used again."""
    step = matching_step(unseal(sealed), code)
    if step is None:
        return False
    return db.execute(update(Account).where(Account.id == account.id, or_(Account.two_step_used.is_(None), Account.two_step_used < step))
        .values(two_step_used=step)).rowcount == 1
