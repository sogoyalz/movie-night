"""Two-step sign-in with an authenticator app."""
from tests import test_accounts as accounts

import unittest
from unittest.mock import patch

from sqlalchemy import select

from app.core.config import settings
from app.models.account import Account
from app.services import two_step
from app.services.authentication import _attempts

PASSWORD = accounts.PASSWORD


class TwoStepTests(unittest.TestCase):
    setUp, tearDown, register = accounts.AccountTests.setUp, accounts.AccountTests.tearDown, accounts.AccountTests.register

    def at(self, step):
        return patch.object(two_step, "time", lambda: step * two_step.PERIOD)

    def turn_on(self, step=1000):
        headers = self.register(self.alice, "alice")
        setup = self.alice.post("/api/auth/two-step/start", json={"password": PASSWORD}, headers=headers).json()
        with self.at(step):
            done = self.alice.post("/api/auth/two-step/confirm", json={"code": two_step.code_at(setup["secret"], step)}, headers=headers)
        self.assertEqual(done.status_code, 200, done.text)
        return headers, setup["secret"], done.json()["recovery_code"]

    def sign_in(self, **more):
        return self.bob.post("/api/auth/login", json={"username": "alice", "password": PASSWORD, **more})

    def test_codes_match_the_published_standard(self):
        # RFC 6238, appendix B, shortened to six digits.
        secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        for seconds, code in ((59, "287082"), (1111111109, "081804"), (20000000000, "353130")):
            self.assertEqual(two_step.code_at(secret, seconds // 30), code)

    def test_signing_in_needs_a_fresh_code(self):
        _, secret, _ = self.turn_on()
        self.assertEqual(self.sign_in().status_code, 428)
        self.assertEqual(self.bob.get("/api/auth/me").status_code, 401)
        self.assertEqual(self.bob.post("/api/auth/login", json={"username": "alice", "password": "wrong-password-entirely"}).status_code, 401)
        with self.at(1010):
            code = two_step.code_at(secret, 1010)
            self.assertEqual(self.sign_in(code="000000" if code != "000000" else "111111").status_code, 401)
            answer = self.sign_in(code=code)
            self.assertEqual((answer.status_code, answer.json()["user"]["two_step"]), (200, True))
            # The same code cannot be used twice, and old ones have expired.
            self.assertEqual(self.sign_in(code=code).status_code, 401)
            self.assertEqual(self.sign_in(code=two_step.code_at(secret, 1005)).status_code, 401)

    def test_nothing_changes_until_the_app_is_proven_and_the_key_is_stored_sealed(self):
        headers = self.register(self.alice, "alice")
        self.assertEqual(self.alice.post("/api/auth/two-step/start", json={"password": "not-the-password"}, headers=headers).status_code, 401)
        setup = self.alice.post("/api/auth/two-step/start", json={"password": PASSWORD}, headers=headers).json()
        self.assertIn(f"secret={setup['secret']}", setup["link"])
        self.assertEqual(self.alice.post("/api/auth/two-step/confirm", json={"code": "000000"}, headers=headers).status_code, 400)
        self.assertEqual(self.sign_in().status_code, 200)
        self.db.expire_all()
        self.assertNotIn(setup["secret"], self.db.scalar(select(Account.two_step_pending)))

    def test_turning_it_on_ends_other_sessions_and_off_needs_password_and_code(self):
        self.register(self.alice, "alice")
        self.assertEqual(self.sign_in().status_code, 200)
        headers = {"X-CSRF-Token": self.alice.get("/api/auth/me").json()["csrf_token"]}
        secret = self.alice.post("/api/auth/two-step/start", json={"password": PASSWORD}, headers=headers).json()["secret"]
        with self.at(1000):
            self.alice.post("/api/auth/two-step/confirm", json={"code": two_step.code_at(secret, 1000)}, headers=headers)
        self.assertEqual((self.bob.get("/api/auth/me").status_code, self.alice.get("/api/auth/me").status_code), (401, 200))
        with self.at(1010):
            off = lambda **body: self.alice.post("/api/auth/two-step/off", json=body, headers=headers).status_code
            self.assertEqual(off(password=PASSWORD), 422)
            self.assertEqual(off(password="not-the-password", code=two_step.code_at(secret, 1010)), 401)
            self.assertEqual(off(password=PASSWORD, code=two_step.code_at(secret, 1010)), 200)
        self.assertEqual(self.sign_in().status_code, 200)

    def test_the_recovery_code_replaces_a_lost_phone(self):
        _, _, recovery = self.turn_on()
        fresh = "another-long-password-456"
        self.assertEqual(self.bob.post("/api/auth/recover", json={"username": "alice", "password": fresh, "recovery_code": recovery}).status_code, 200)
        answer = self.bob.post("/api/auth/login", json={"username": "alice", "password": fresh})
        self.assertEqual((answer.status_code, answer.json()["user"]["two_step"]), (200, False))

    def test_guessing_codes_is_limited(self):
        self.turn_on()
        _attempts.clear()
        with self.at(1010):
            self.assertIn(429, [self.sign_in(code=f"{number:06}").status_code for number in range(12)])

    def test_a_live_server_without_its_own_key_refuses(self):
        with patch("app.core.config.Settings.is_production", True):
            self.assertFalse(two_step.available())
            with patch.object(settings, "SECRET_KEY", "k" * 40):
                self.assertTrue(two_step.available())


if __name__ == "__main__":
    unittest.main()
