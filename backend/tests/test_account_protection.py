"""Signed-in browsers, weak passwords and what the API says about itself."""
import os
os.environ.update(DATABASE_URL="sqlite://", REDIS_URL="", ENABLE_STARTUP_SYNC="false", ENABLE_RATE_LIMIT="false", TMDB_API_KEY="", OMDB_API_KEY="", YOUTUBE_API_KEY="")
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.services import authentication
from app.services.devices import device_name
from app.services.password_rules import weak_password
from main import app

MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1"
PASSWORD = "seven-quiet-lanterns"


class AccountProtectionTests(unittest.TestCase):
    def setUp(self):
        authentication._attempts.clear()
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)

        def database():
            with Session(self.engine) as db:
                yield db
        app.dependency_overrides[get_db] = database

    def tearDown(self):
        app.dependency_overrides.pop(get_db, None)
        self.engine.dispose()

    def enter(self, action, username, agent, password=PASSWORD):
        browser = TestClient(app, base_url="http://localhost", headers={"user-agent": agent, "origin": "http://localhost:3000"})
        reply = browser.post(f"/api/auth/{action}", json={"username": username, "password": password})
        return browser, reply

    def test_a_person_sees_and_ends_only_their_own_browsers(self):
        mac, joined = self.enter("register", "lantern_one", MAC)
        self.assertEqual(joined.status_code, 201, joined.text)
        phone, _ = self.enter("login", "lantern_one", PHONE)
        stranger, reply = self.enter("register", "someone_else", MAC)
        rows = mac.get("/api/auth/sessions").json()
        self.assertEqual([(row["device"], row["current"]) for row in rows], [("Chrome on Mac", True), ("Safari on iPhone", False)])
        self.assertTrue(all(row["signed_in_at"] for row in rows))
        path, token = f"/api/auth/sessions/{rows[1]['id']}", {"x-csrf-token": joined.json()["csrf_token"]}
        self.assertEqual(stranger.delete(path, headers={"x-csrf-token": reply.json()["csrf_token"]}).status_code, 404)
        self.assertEqual(mac.delete(path).status_code, 403)
        self.assertEqual(phone.get("/api/auth/me").status_code, 200)
        self.assertEqual(mac.delete(path, headers=token).status_code, 200)
        self.assertEqual(phone.get("/api/auth/me").status_code, 401)
        self.assertEqual(mac.delete(f"/api/auth/sessions/{rows[0]['id']}", headers=token).status_code, 404)
        self.assertEqual(TestClient(app, base_url="http://localhost").get("/api/auth/sessions").status_code, 401)

    def test_easy_passwords_are_refused_for_new_accounts(self):
        _, reply = self.enter("register", "lantern_two", MAC, "password1234")
        self.assertEqual(reply.status_code, 400)
        for password in ("123456789012", "aaaaaaaaaaaa", "Password!2026", "abcdefghijkl", "987654321098", "my-lantern_two-pass"):
            self.assertIsNotNone(weak_password(password, "lantern_two"), password)
        for password in (PASSWORD, "correct horse battery", "Xk9#mPq2vL7!"):
            self.assertIsNone(weak_password(password, "lantern_two"), password)

    def test_browser_names(self):
        self.assertEqual(device_name(MAC.replace("Safari/537.36", "Safari/537.36 Edg/140.0")), "Edge on Mac")
        self.assertEqual((device_name("curl/8"), device_name(None)), (None, None))

    def test_public_answers_say_little_and_run_nothing(self):
        browser = TestClient(app, base_url="http://localhost")
        with patch("app.core.config.Settings.is_production", True):
            self.assertEqual(browser.get("/health").json(), {"status": "healthy"})
            self.assertEqual(set(browser.get("/health/ready").json()), {"status", "ready", "commit"})  # The code is public; publishing waits for this commit.
            self.assertNotIn("version", browser.get("/").json())
            self.assertIn("default-src 'none'", browser.get("/health/live").headers["content-security-policy"])


if __name__ == "__main__":
    unittest.main()
