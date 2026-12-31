import asyncio
import tempfile
import threading
import time
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session
import test_accounts as accounts
from test_accounts import ORIGIN
from app.db.base import Base
from app.db.session import get_db
from app.models import Movie
from app.models.account import Account
from app.models.movie_night import MovieNight, NightMember
from app.services import room_signals
from app.services.authentication import COOKIE, GUEST_COOKIE, now
from main import app

ROOMS = '/api/movie-nights'


class GuestTests(unittest.TestCase):
    register = accounts.AccountTests.register

    def setUp(self):
        accounts.AccountTests.setUp(self)
        for i in range(10):
            self.db.add(Movie(tmdb_id=800000+i, slug=f'night-{i}', title=f'Night Film {i}', release_date=date(2020, 1, 1), genres=['Comedy'], tmdb_popularity=i))
        self.db.commit()
        self.host = self.register(self.alice, 'alice')
        room = self.alice.post(ROOMS, json={'title': 'Friday'}, headers=self.host).json()
        self.rid, self.token, self.path = room['id'], room['invite_token'], f"{ROOMS}/{room['id']}"

    tearDown = accounts.AccountTests.tearDown

    def enter(self, client, name='Maya', token=None):
        return client.post(ROOMS + '/guest', json={'token': token or self.token, 'name': name})

    def join(self, client, name='Maya', token=None):
        response = self.enter(client, name, token)
        self.assertEqual(response.status_code, 201, response.text)
        return {'X-CSRF-Token': response.json()['guest']['csrf_token']}

    def browser(self):
        client = TestClient(app, base_url='http://localhost', headers={'Origin': ORIGIN})
        self.addCleanup(client.close)
        return client

    def test_guest_takes_part_in_the_whole_night(self):
        guest = self.join(self.bob)
        self.assertEqual(self.bob.put(self.path + '/preferences', json={'genres': ['Comedy']}, headers=guest).status_code, 200)
        self.assertEqual(self.alice.post(self.path + '/start', headers=self.host).status_code, 200)
        room = self.bob.get(self.path).json()
        self.assertEqual([(m['username'], m['is_guest']) for m in room['members']], [('alice', False), ('Maya', True)])
        self.assertFalse(room['is_host'])
        for movie in room['movies']:
            for client, headers in ((self.alice, self.host), (self.bob, guest)):
                self.assertEqual(client.put(self.path + '/vote', json={'movie_id': movie['id'], 'choice': 'yes'}, headers=headers).status_code, 200)
        self.assertEqual(self.bob.post(self.path + '/reveal', headers=guest).status_code, 403)
        self.assertEqual(self.alice.post(self.path + '/reveal', headers=self.host).status_code, 200)
        self.assertTrue(self.bob.get(self.path).json()['results'])

    def test_guest_access_stops_at_the_room(self):
        guest = self.join(self.bob)
        cookie = next(c for c in self.bob.cookies.jar if c.name == GUEST_COOKIE)
        self.assertEqual(cookie.path, ROOMS)
        self.assertTrue(cookie.has_nonstandard_attr('HttpOnly'))
        other = self.alice.post(ROOMS, json={'title': 'Other'}, headers=self.host).json()
        self.assertEqual(self.bob.get(f"{ROOMS}/{other['id']}").status_code, 401)
        self.assertEqual(self.bob.get(ROOMS).status_code, 401)
        self.assertEqual(self.bob.post(ROOMS, json={'title': 'Mine'}, headers=guest).status_code, 401)
        self.assertEqual(self.bob.post(ROOMS + '/join', json={'token': other['invite_token']}, headers=guest).status_code, 401)
        # The guest's own token, moved by hand into the account cookie, opens nothing.
        forged = self.browser()
        forged.cookies.set(COOKIE, cookie.value)
        for path in ('/api/auth/me', '/api/auth/export', '/api/watchlist', ROOMS, self.path):
            self.assertEqual(forged.get(path).status_code, 401, path)
        username = self.db.scalar(select(Account.username).where(Account.guest_until.is_not(None)))
        self.assertEqual(self.browser().post('/api/auth/login', json={'username': username, 'password': '!' * 12}).status_code, 422)

    def test_guest_writes_need_their_own_token_and_origin(self):
        self.join(self.bob)
        save = lambda headers: self.bob.put(self.path + '/preferences', json={'genres': []}, headers=headers).status_code
        self.assertEqual(save({}), 403)
        self.assertEqual(save(self.host), 403)
        self.assertEqual(self.browser().post(ROOMS + '/guest', json={'token': self.token, 'name': 'Eve'}, headers={'Origin': 'https://evil.example'}).status_code, 403)

    def test_names_cannot_imitate_or_hide(self):
        self.join(self.bob, '  Maya   K ')
        self.assertEqual(self.bob.get(ROOMS + '/guest').json()['guest']['user']['username'], 'Maya K')
        for name in ('alice', 'ALICE', 'maya k', 'ａｌｉｃｅ'):
            self.assertEqual(self.enter(self.browser(), name).status_code, 409, name)
        for name in ('', '   ', '...', 'al\u200bice', '\u202ealice', 'x' * 25, 'a\nb\x00'):
            self.assertEqual(self.enter(self.browser(), name).status_code, 422, repr(name))

    def test_invite_rules_apply_to_guests(self):
        self.assertEqual(self.enter(self.bob, token='x' * 43).status_code, 404)
        again = self.join(self.bob)
        self.assertEqual(self.join(self.bob, 'Someone else'), again, 'The same browser keeps its seat')
        for i in range(6): self.join(self.browser(), f'Guest {i}')
        self.assertEqual(self.enter(self.browser(), 'Ninth').status_code, 409)
        self.assertEqual(self.alice.post(self.path + '/start', headers=self.host).status_code, 200)
        self.assertEqual(self.enter(self.browser(), 'Late').status_code, 409)
        room = self.db.get(MovieNight, self.rid); room.expires_at = now() - timedelta(seconds=1); self.db.commit()
        accounts._attempts.clear()  # Every test browser shares one address, so they share its limit.
        self.assertEqual(self.enter(self.browser(), 'Later').status_code, 410)

    def test_removed_guest_is_erased_and_locked_out(self):
        self.join(self.bob)
        guest = next(m for m in self.alice.get(self.path).json()['members'] if m['is_guest'])
        self.assertEqual(self.alice.post(self.path + '/remove-member', json={'account_id': guest['account_id']}, headers=self.host).status_code, 200)
        self.assertEqual(self.bob.get(self.path).status_code, 401)
        self.assertEqual(self.enter(self.bob).status_code, 404, 'The old link stops working')
        self.assertIsNone(self.db.scalar(select(Account.id).where(Account.guest_until.is_not(None))))

    def test_signing_in_takes_over_the_guest_seat(self):
        guest = self.join(self.bob)
        self.bob.put(self.path + '/preferences', json={'genres': ['Comedy'], 'limits': {'max_runtime': 120}}, headers=guest)
        bob = self.register(self.bob, 'bob')
        self.assertEqual(self.enter(self.bob, 'Again').status_code, 409)
        self.assertEqual(self.bob.post(ROOMS + '/join', json={'token': self.token}, headers=bob).status_code, 200)
        room = self.bob.get(self.path).json()
        self.assertEqual([m['username'] for m in room['members']], ['alice', 'bob'])
        self.assertEqual(room['preferences']['genres'], ['Comedy'])
        self.assertEqual(room['preferences']['limits']['max_runtime'], 120)
        self.assertIsNone(self.bob.get(ROOMS + '/guest').json()['guest'])

    def test_old_guests_are_deleted_but_accounts_stay(self):
        self.join(self.bob)
        account = self.db.scalar(select(Account).where(Account.guest_until.is_not(None)))
        room = self.db.get(MovieNight, self.rid)
        self.assertEqual(account.guest_until, room.expires_at + timedelta(hours=24))
        account.guest_until = now() - timedelta(seconds=1); self.db.commit()
        self.alice.post(ROOMS, json={'title': 'Next week'}, headers=self.host)
        self.assertEqual(list(self.db.scalars(select(Account.username))), ['alice'])
        self.assertEqual(self.db.scalar(select(func.count()).select_from(NightMember).where(NightMember.room_id == self.rid)), 1)
        self.assertEqual(self.bob.get(self.path).status_code, 401)


class LiveRoomTests(unittest.TestCase):
    """Requests run at the same time here, so each one needs its own connection."""
    register = accounts.AccountTests.register

    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup)
        self.engine = create_engine('sqlite:///' + str(Path(folder.name) / 'live.sqlite'), connect_args={'check_same_thread': False, 'timeout': 10})
        event.listen(self.engine, 'connect', lambda connection, _: connection.execute('PRAGMA foreign_keys=ON'))
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        def database():
            with Session(self.engine) as db: yield db
        app.dependency_overrides[get_db] = database
        self.addCleanup(app.dependency_overrides.clear)
        accounts._attempts.clear()
        self.alice = TestClient(app, base_url='http://localhost', headers={'Origin': ORIGIN})
        self.bob = TestClient(app, base_url='http://localhost', headers={'Origin': ORIGIN})
        self.addCleanup(self.alice.close); self.addCleanup(self.bob.close)
        self.host = self.register(self.alice, 'alice')
        room = self.alice.post(ROOMS, json={'title': 'Live'}, headers=self.host).json()
        self.token, self.path = room['invite_token'], f"{ROOMS}/{room['id']}"
        self.revision = self.alice.get(self.path + '/version').json()['revision']

    def listen(self, after):
        result = {}
        def run():
            started = time.monotonic()
            response = self.alice.get(self.path + '/version', params={'after': after})
            result.update(status=response.status_code, body=response.json(), seconds=time.monotonic() - started)
        thread = threading.Thread(target=run); thread.start()
        return thread, result

    def waiting(self):
        deadline = time.monotonic() + 5
        while not room_signals._waiters and time.monotonic() < deadline: time.sleep(.01)
        self.assertTrue(room_signals._waiters)

    def test_a_join_reaches_an_open_page_at_once(self):
        # A long recheck proves that the signal, not the timer, delivered it.
        with patch.object(room_signals, 'RECHECK_SECONDS', 15):
            thread, result = self.listen(self.revision); self.waiting()
            time.sleep(.3); self.assertTrue(thread.is_alive())
            saved = time.monotonic()
            self.assertEqual(self.bob.post(ROOMS + '/guest', json={'token': self.token, 'name': 'Maya'}).status_code, 201)
            thread.join(5)
        self.assertLess(time.monotonic() - saved, 3)
        self.assertEqual(result['status'], 200)
        self.assertNotEqual(result['body']['revision'], self.revision)
        self.assertFalse(room_signals._waiters); self.assertFalse(room_signals._people)

    def test_changes_without_a_signal_are_found_by_the_recheck(self):
        with patch.object(room_signals, 'RECHECK_SECONDS', .2), patch.object(room_signals, 'wake'):
            thread, result = self.listen(self.revision); self.waiting()
            self.bob.post(ROOMS + '/guest', json={'token': self.token, 'name': 'Maya'})
            thread.join(5)
        self.assertNotEqual(result['body']['revision'], self.revision)

    def test_a_quiet_room_answers_after_the_hold(self):
        with patch.object(room_signals, 'HOLD_SECONDS', .5):
            thread, result = self.listen(self.revision); thread.join(5)
        self.assertGreaterEqual(result['seconds'], .5)
        self.assertEqual(result['body']['revision'], self.revision)

    def test_an_old_revision_answers_immediately(self):
        thread, result = self.listen('old'); thread.join(5)
        self.assertLess(result['seconds'], 2)

    def test_waiting_is_private_and_holds_no_connection(self):
        self.assertEqual(self.bob.get(self.path + '/version', params={'after': 'x'}).status_code, 401)
        thread, _ = self.listen(self.revision); self.waiting(); time.sleep(.2)
        self.assertEqual(self.engine.pool.checkedout(), 0)
        self.bob.post(ROOMS + '/guest', json={'token': self.token, 'name': 'Maya'}); thread.join(5)

    def test_one_person_cannot_take_every_seat(self):
        async def scenario():
            with room_signals.waiting('a', 1) as a, room_signals.waiting('a', 1) as b, room_signals.waiting('b', 1) as c, room_signals.waiting('b', 1) as d:
                with room_signals.waiting('b', 1) as refused, room_signals.waiting('b', 2) as friend:
                    return all((a, b, c, d, friend)), refused
        admitted, refused = asyncio.run(scenario())
        self.assertTrue(admitted); self.assertIsNone(refused)
        self.assertFalse(room_signals._waiters); self.assertFalse(room_signals._people)

    def test_undone_changes_wake_nobody(self):
        with patch.object(room_signals, 'wake') as wake, Session(self.engine) as db:
            room_signals.touch(db, 'room'); db.execute(select(1)); db.rollback()
            db.execute(select(1)); db.commit()
            wake.assert_not_called()


if __name__ == '__main__':
    unittest.main()
