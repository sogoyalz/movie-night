"""Authenticated deletion receipts stored independently of database snapshots.

They live in a separate database (ERASURE_LEDGER_URL) or, on a server with a
permanent disk, in a file (ERASURE_LEDGER_PATH). The database wins if both are set.
"""
import fcntl
import hashlib
import hmac
import json
import os
import uuid
from pathlib import Path
from sqlalchemy import create_engine, delete, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import NullPool
from app.core.config import libpq_driver, settings
from app.models.account import Account, AccountErasure
from app.services.authentication import now


def signed_record(receipt, key):
    body = {'erasure_key': receipt.erasure_key, 'requested_at': receipt.requested_at.isoformat()}
    encoded = json.dumps(body, sort_keys=True, separators=(',',':')).encode()
    return {**body, 'signature':hmac.new(key.encode(),encoded,hashlib.sha256).hexdigest()}


def _ledger_database(url):
    url = libpq_driver(url)
    options = {'connect_timeout': 10, 'prepare_threshold': None} if url.startswith('postgresql') else {}
    return create_engine(url, poolclass=NullPool, connect_args=options, hide_parameters=True)


def _append_to_database(url, records):
    # No conflict target: naming one would need read access, and the API only has permission to add.
    try:
        with _ledger_database(url).begin() as ledger:
            ledger.execute(text('INSERT INTO erasure_receipts (erasure_key, requested_at, signature) '
                                'VALUES (:erasure_key, :requested_at, :signature) ON CONFLICT DO NOTHING'), records)
    except SQLAlchemyError as error:
        raise RuntimeError(f'Erasure ledger is unavailable ({type(error).__name__})') from None


def publish_pending(db, everything=False):
    """Copy receipts to the ledger. With everything=True, also repeat those already sent, in case the ledger was replaced."""
    if settings.ERASURE_LEDGER_URL:
        if len(settings.ERASURE_LEDGER_KEY) < 32:
            raise RuntimeError('Erasure ledger signing key is required')
        rows = list(db.scalars(select(AccountErasure) if everything else
                               select(AccountErasure).where(AccountErasure.exported_at.is_(None)).limit(1000)))
        if rows:
            _append_to_database(settings.ERASURE_LEDGER_URL, [signed_record(row, settings.ERASURE_LEDGER_KEY) for row in rows])
            for row in rows:
                row.exported_at = row.exported_at or now()
            db.commit()
        return len(rows)
    if not settings.ERASURE_LEDGER_PATH:
        if settings.is_production:
            raise RuntimeError('Erasure ledger is required')
        return 0
    if len(settings.ERASURE_LEDGER_KEY) < 32:
        raise RuntimeError('Erasure ledger signing key is required')
    rows = list(db.scalars(select(AccountErasure).where(AccountErasure.exported_at.is_(None)).limit(1000)))
    if not rows:
        return 0
    path = Path(settings.ERASURE_LEDGER_PATH)
    path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    # Append before acknowledgement. A crash before marking exported may append
    # duplicate receipts; replay is idempotent. Never overwrite the whole ledger.
    descriptor = os.open(path, os.O_WRONLY|os.O_CREAT|os.O_APPEND,0o600)
    with os.fdopen(descriptor,'a') as file:
        fcntl.flock(file,fcntl.LOCK_EX)
        for row in rows:file.write(json.dumps(signed_record(row,settings.ERASURE_LEDGER_KEY),sort_keys=True)+'\n')
        file.flush();os.fsync(file.fileno())
    for row in rows:row.exported_at=now()
    db.commit()
    return len(rows)


def database_records(url):
    with _ledger_database(url).connect() as ledger:
        return [dict(row) for row in ledger.execute(text('SELECT erasure_key, requested_at, signature FROM erasure_receipts')).mappings()]


def receipt_keys(source, key):
    """Every erased account's key, from a ledger file or a ledger database URL."""
    if len(key) < 32:
        raise ValueError('A valid erasure ledger key is required')
    if '://' in str(source):
        return _verified_keys(database_records(str(source)), key)
    with Path(source).open() as file:
        fcntl.flock(file, fcntl.LOCK_SH)
        return _verified_keys([json.loads(line) for line in file], key)


def _verified_keys(records, key):
    keys=set()
    # Validate the complete ledger before touching any restored row.
    for record in records:
        if set(record) != {'erasure_key','requested_at','signature'}:
            raise ValueError('Invalid erasure receipt')
        identity=str(uuid.UUID(record['erasure_key']))
        encoded=json.dumps({'erasure_key':identity,'requested_at':record['requested_at']},sort_keys=True,separators=(',',':')).encode()
        expected=hmac.new(key.encode(),encoded,hashlib.sha256).hexdigest()
        if not isinstance(record['signature'],str) or not record['signature'].isascii() or not hmac.compare_digest(expected,record['signature']):
            raise ValueError('Invalid erasure receipt signature')
        keys.add(identity)
    return keys


def replay(db, path, key):
    keys = receipt_keys(path, key)
    removed=0
    ordered=sorted(keys)
    for offset in range(0,len(ordered),500):
        removed += db.execute(delete(Account).where(Account.erasure_key.in_(ordered[offset:offset+500]))).rowcount
    db.commit()
    return removed
