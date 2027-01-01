"""Deletion receipts in their own database, and the live checker's judgement."""
import os
os.environ.update(DATABASE_URL="sqlite://", REDIS_URL="", ENABLE_STARTUP_SYNC="false", ENABLE_RATE_LIMIT="false", TMDB_API_KEY="", OMDB_API_KEY="", YOUTUBE_API_KEY="")
from datetime import datetime, timedelta, timezone
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine, select, text

from app.core.config import settings
from app.models.account import Account, AccountErasure
from app.services.erasure_ledger import publish_pending, replay
from tests import test_accounts as accounts

KEY = "test-erasure-ledger-key-that-is-long-enough"


def script(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).resolve().parents[2] / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


check_live = script("check_live")
publish_api = script("publish_api")


class LedgerDatabaseTests(unittest.TestCase):
    register = accounts.AccountTests.register

    def setUp(self):
        accounts.AccountTests.setUp(self)
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.url = f"sqlite:///{folder.name}/ledger.sqlite"
        self.ledger = create_engine(self.url)
        self.addCleanup(self.ledger.dispose)
        with self.ledger.begin() as db:
            db.execute(text("CREATE TABLE erasure_receipts (erasure_key TEXT PRIMARY KEY, requested_at TEXT NOT NULL, signature TEXT NOT NULL)"))
        for name, value in (("ERASURE_LEDGER_URL", self.url), ("ERASURE_LEDGER_KEY", KEY)):
            change = patch.object(settings, name, value)
            change.start()
            self.addCleanup(change.stop)

    tearDown = accounts.AccountTests.tearDown

    def receipts(self):
        with self.ledger.connect() as db:
            return db.execute(text("SELECT count(*) FROM erasure_receipts")).scalar()

    def test_a_deleted_account_stays_deleted_after_an_older_copy_is_restored(self):
        headers = self.register(self.alice, "alice")
        before = self.db.scalar(select(Account)).erasure_key
        reply = self.alice.post("/api/auth/delete-account", json={"password": accounts.PASSWORD}, headers=headers)
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual(self.receipts(), 1)
        self.db.add(Account(username="alice", password_hash="from-an-older-copy", erasure_key=before))
        self.db.add(Account(username="bob", password_hash="still-a-member"))
        self.db.commit()
        self.assertEqual(replay(self.db, self.url, KEY), 1)
        self.assertEqual(list(self.db.scalars(select(Account.username))), ["bob"])

    def test_receipts_are_sent_again_to_a_replaced_ledger_and_forgeries_are_refused(self):
        self.db.add(AccountErasure(erasure_key="7b0d7a4e-4f0e-4a43-9a5e-0a8f5b1f9c11", requested_at=datetime(2026, 1, 1), exported_at=datetime(2026, 1, 1)))
        self.db.commit()
        self.assertEqual(publish_pending(self.db), 0)
        self.assertEqual((publish_pending(self.db, everything=True), publish_pending(self.db, everything=True), self.receipts()), (1, 1, 1))
        with self.ledger.begin() as db:
            db.execute(text("UPDATE erasure_receipts SET signature = 'forged'"))
        with self.assertRaises(ValueError):
            replay(self.db, self.url, KEY)

    def test_an_unreachable_ledger_is_reported_without_its_address(self):
        self.db.add(AccountErasure(erasure_key="7b0d7a4e-4f0e-4a43-9a5e-0a8f5b1f9c12", requested_at=datetime(2026, 1, 1)))
        self.db.commit()
        with patch.object(settings, "ERASURE_LEDGER_URL", "sqlite:////no-such-folder/private-name.sqlite"), self.assertRaises(RuntimeError) as raised:
            publish_pending(self.db)
        self.assertNotIn("private-name", str(raised.exception))
        self.db.rollback()
        self.assertIsNone(self.db.scalar(select(AccountErasure)).exported_at)


class LiveCheckTests(unittest.TestCase):
    def test_the_daily_job_is_judged_by_its_result_and_age(self):
        now = datetime(2026, 5, 2, 12, tzinfo=timezone.utc)
        run = lambda result, hours: {"conclusion": result, "html_url": "https://example.test/1", "created_at": (now - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")}
        self.assertIsNone(check_live.job_problem(run("success", 30), now))
        self.assertIn("40 hours", check_live.job_problem(run("success", 40), now))
        self.assertIn("failure", check_live.job_problem(run("failure", 1), now))
        self.assertEqual(check_live.job_problem(None, now), "has never run")

    def test_a_check_retries_while_the_server_wakes_and_then_reports(self):
        answers = iter([OSError(), OSError(), None])
        def check():
            answer = next(answers)
            if answer:
                raise answer
        self.assertIsNone(check_live.attempt(check, seconds=5, pause=0))
        def down():
            raise OSError()
        self.assertIn("did not answer", check_live.attempt(down))

    def test_publishing_waits_for_the_asked_commit_and_gives_up_in_time(self):
        answers = iter(["old", None, "new"])
        self.assertTrue(publish_api.wait_for("new", lambda: next(answers), seconds=5, pause=0))
        self.assertFalse(publish_api.wait_for("new", lambda: "old", seconds=0, pause=0))

    def test_an_unknown_live_version_is_always_published(self):
        self.assertFalse(publish_api.same_api(None, "HEAD"))
        self.assertFalse(publish_api.same_api("not-a-commit", "HEAD"))

    def test_publishing_only_calls_a_render_deploy_hook(self):
        self.assertEqual(publish_api.hook_address("https://api.render.com/deploy/srv-1?key=k", "abc"), "https://api.render.com/deploy/srv-1?key=k&ref=abc")
        for wrong in ("", "http://api.render.com/deploy/srv-1?key=k", "https://example.test/deploy?key=k", "https://api.render.com/deploy/srv-1"):
            with self.assertRaises(SystemExit):
                publish_api.hook_address(wrong, "abc")


if __name__ == "__main__":
    unittest.main()
