"""Many requests at once must queue, not block each other.

A request that holds a connection still needs a worker thread to finish. If every
thread is itself waiting for a connection, nobody can move until a timeout.
"""
import asyncio
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool
import test_accounts as accounts
from test_accounts import ORIGIN
from app.db import session as database
from app.db.base import Base
from app.db.session import get_db
from main import app

ROOMS = '/api/movie-nights'
CAPACITY = 5  # The production pool: three connections plus two extra.


class ConnectionSlotTests(unittest.TestCase):
    register = accounts.AccountTests.register

    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup)
        self.engine = create_engine('sqlite:///' + str(Path(folder.name) / 'busy.sqlite'), poolclass=QueuePool, pool_size=3, max_overflow=2, pool_timeout=5,
            connect_args={'check_same_thread': False, 'timeout': 10})
        event.listen(self.engine, 'connect', lambda connection, _: connection.execute('PRAGMA foreign_keys=ON'))
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        # The real get_db is under test, pointed at a small database.
        app.dependency_overrides.pop(get_db, None)
        for name, value in (('SessionLocal', sessionmaker(bind=self.engine, autoflush=False)), ('CAPACITY', CAPACITY)):
            replaced = patch.object(database, name, value, create=True); replaced.start(); self.addCleanup(replaced.stop)
        accounts._attempts.clear()
        client = TestClient(app, base_url='http://localhost', headers={'Origin': ORIGIN}); self.addCleanup(client.close)
        self.csrf = self.register(client, 'alice')
        self.room = f"{ROOMS}/{client.post(ROOMS, json={'title': 'Busy'}, headers=self.csrf).json()['id']}"
        self.headers = {'Origin': ORIGIN, **self.csrf, 'Cookie': '; '.join(f'{c.name}={c.value}' for c in client.cookies.jar)}

    def together(self, scenario):
        async def run():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://localhost', headers=self.headers, timeout=60) as client:
                return await scenario(client)
        started = time.monotonic()
        result = asyncio.run(run())
        self.assertEqual(self.engine.pool.checkedout(), 0, 'Every connection is returned')
        return result, time.monotonic() - started

    def crowd(self, path):
        async def scenario(client):
            return await asyncio.gather(*(client.get(path) for _ in range(150)))
        responses, seconds = self.together(scenario)
        self.assertEqual({response.status_code for response in responses}, {200}, path)
        self.assertLess(seconds, 4.5, path)

    def test_room_pages(self):
        self.crowd(self.room)

    def test_room_updates(self):
        self.crowd(self.room + '/version')

    def test_watchlists(self):
        self.crowd('/api/watchlist')

    def test_public_pages(self):
        self.crowd('/api/movies?page=1')

    def test_saving_works_while_many_pages_load(self):
        async def scenario(client):
            return await asyncio.gather(*(client.put(self.room + '/preferences', json={'genres': ['Comedy']}) if i % 10 == 0 else client.get(self.room) for i in range(150)))
        responses, seconds = self.together(scenario)
        self.assertEqual({response.status_code for response in responses}, {200})
        self.assertLess(seconds, 4.5)

    def test_waiting_pages_and_slow_providers_leave_room_for_others(self):
        from app.api import movie_nights
        from app.services import room_signals
        reading = threading.Semaphore(0); finish = threading.Event()
        def slow(message, use_ai):
            reading.release(); finish.wait(10)
            return {'genres': [], 'limits': {}, 'unsupported': [], 'understood': False, 'source': 'rules'}
        async def scenario(client):
            revision = (await client.get(self.room + '/version')).json()['revision']
            held = [asyncio.create_task(client.post(self.room + '/mood', json={'message': 'funny'})) for _ in range(CAPACITY + 2)]
            held += [asyncio.create_task(client.get(self.room + '/version', params={'after': revision})) for _ in range(room_signals.MAX_PER_PERSON)]
            for _ in range(CAPACITY + 2): self.assertTrue(await asyncio.to_thread(reading.acquire, timeout=3))
            started = time.monotonic()
            ordinary = await client.get('/api/watchlist')
            taken = time.monotonic() - started
            finish.set()
            return ordinary.status_code, taken, [task.status_code for task in await asyncio.gather(*held)]
        with patch.object(movie_nights, 'read_mood', slow), patch.object(room_signals, 'HOLD_SECONDS', 1):
            (status, taken, held), _ = self.together(scenario)
        self.assertEqual(status, 200); self.assertLess(taken, 1); self.assertEqual(set(held), {200})

    def test_overload_is_refused_quickly_and_recovers(self):
        async def scenario(client):
            async with asyncio.TaskGroup() as group:
                done = asyncio.Event()
                async def occupy():
                    async with database.connection_slot(): await done.wait()
                for _ in range(CAPACITY): group.create_task(occupy())
                await asyncio.sleep(.05)
                refused = await client.get('/api/watchlist')
                done.set()
            return refused, await client.get('/api/watchlist')
        with patch.object(database, 'SLOT_WAIT_SECONDS', .2):
            (refused, recovered), _ = self.together(scenario)
        self.assertEqual(refused.status_code, 503); self.assertIn('retry-after', refused.headers)
        self.assertEqual(recovered.status_code, 200)

    def test_failed_and_cancelled_requests_return_their_place(self):
        async def scenario(client):
            for _ in range(CAPACITY * 2): self.assertEqual((await client.get(ROOMS + '/missing')).status_code, 404)
            for _ in range(CAPACITY * 2):
                task = asyncio.create_task(client.get(self.room + '/version', params={'after': (await client.get(self.room + '/version')).json()['revision']}))
                await asyncio.sleep(.03); task.cancel()
                with self.assertRaises(asyncio.CancelledError): await task
            tasks = [asyncio.create_task(client.get(self.room)) for _ in range(40)]
            await asyncio.sleep(.01)
            for task in tasks: task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            return await client.get(self.room)
        response, _ = self.together(scenario)
        self.assertEqual(response.status_code, 200)


if __name__ == '__main__':
    unittest.main()
