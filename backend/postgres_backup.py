"""Back up a PostgreSQL database, and prove the copy works by restoring it.

    python postgres_backup.py dump DIRECTORY      copy DATABASE_URL into DIRECTORY
    python postgres_backup.py restore DIRECTORY   load the copy into RESTORE_URL and check it

The restore refuses a database that already holds tables, so it can never replace
a live one. Accounts deleted since the copy was made are removed again, using the
receipts in ERASURE_LEDGER_URL (signed with ERASURE_LEDGER_KEY).
Set PG_BIN to the folder holding pg_dump and pg_restore if they are not on the path.
"""
import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import subprocess

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

FILE, REPORT = "movie-night.dump", "report.json"
VARIABLES = {"host": "PGHOST", "port": "PGPORT", "user": "PGUSER", "password": "PGPASSWORD", "dbname": "PGDATABASE",
             "sslmode": "PGSSLMODE", "channel_binding": "PGCHANNELBINDING"}


def run_tool(name, url, *args):
    # Passed through the environment: arguments are visible to every program on the machine.
    details = {VARIABLES[key]: str(value) for key, value in conninfo_to_dict(url).items() if key in VARIABLES}
    subprocess.run([str(Path(os.getenv("PG_BIN", "")) / name), *args], env={**os.environ, **details}, check=True)


def count_rows(connection):
    names = [row[0] for row in connection.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")]
    return {name: connection.execute(sql.SQL("SELECT count(*) FROM public.{}").format(sql.Identifier(name))).fetchone()[0] for name in names}


def dump(url, directory):
    directory.mkdir(parents=True, exist_ok=True)
    with psycopg.connect(url) as connection:
        # The counts and the copy see the same moment, even if someone signs up in between.
        connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        snapshot = connection.execute("SELECT pg_export_snapshot()").fetchone()[0]
        rows = count_rows(connection)
        if not rows.get("movies"):
            raise SystemExit("Refusing to keep a backup without films")
        run_tool("pg_dump", url, "--format=custom", "--schema=public", "--no-owner", "--no-privileges",
                 f"--snapshot={snapshot}", f"--file={directory / FILE}")
    report = {"made_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "bytes": (directory / FILE).stat().st_size, "rows": rows}
    (directory / REPORT).write_text(json.dumps(report, indent=2))
    return report


def restore(url, directory, ledger_url, ledger_key):
    report = json.loads((directory / REPORT).read_text())
    with psycopg.connect(url, autocommit=True) as connection:
        if count_rows(connection):
            raise SystemExit("RESTORE_URL already holds tables; restore into an empty database")
        connection.execute("DROP SCHEMA IF EXISTS public")
    run_tool("pg_restore", url, "--no-owner", "--no-privileges", "--exit-on-error", "--single-transaction",
             f"--dbname={conninfo_to_dict(url)['dbname']}", str(directory / FILE))
    with psycopg.connect(url) as connection:
        restored = count_rows(connection)
    if restored != report["rows"]:
        raise SystemExit("The restored rows differ from the original")
    return {"made_at": report["made_at"], "tables": len(restored), "films": restored["movies"],
            "deleted_accounts_removed_again": replay_deletions(url, ledger_url, ledger_key)}


def replay_deletions(url, ledger_url, ledger_key):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from app.core.config import libpq_driver
    from app.services.erasure_ledger import replay
    engine = create_engine(libpq_driver(url))
    try:
        with Session(engine) as db:
            return replay(db, ledger_url, ledger_key)
    finally:
        engine.dispose()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", choices=["dump", "restore"])
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.action == "dump":
        result = dump(os.environ["DATABASE_URL"], args.directory)
    else:
        result = restore(os.environ["RESTORE_URL"], args.directory, os.environ["ERASURE_LEDGER_URL"], os.environ["ERASURE_LEDGER_KEY"])
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
