"""The free hosting recipe must start and serve people, using its real settings."""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import yaml

from app.core.config import settings
from app.services import redis_store
from production_check import configuration_checks

BACKEND = Path(__file__).resolve().parents[1]
RECIPE = BACKEND.parent / 'render.free.yaml'
ORIGIN = 'https://site.example.com'

VISIT = '''
import json
from fastapi.testclient import TestClient
from main import app
out = {}
with TestClient(app, base_url='https://api.example.com', headers={'origin': 'https://site.example.com'}) as client:
    out['ready'] = client.get('/health/ready').status_code
    movies = client.get('/api/movies')
    out['movies'] = [movies.status_code, len(movies.json())]
    secret = 'correct-horse-battery'
    leaver = client.post('/api/auth/register', json={'username': 'leaver', 'password': secret})
    out['delete'] = client.post('/api/auth/delete-account', json={'password': secret}, headers={'x-csrf-token': leaver.json().get('csrf_token', '')}).status_code
    person = {'username': 'freeuser', 'password': secret}
    joined = client.post('/api/auth/register', json=person)
    out['register'] = joined.status_code
    csrf = {'x-csrf-token': joined.json().get('csrf_token', '')}
    movie_id = movies.json()[0]['id'] if movies.status_code == 200 and movies.json() else 1
    out['save'] = client.put(f'/api/watchlist/{movie_id}', headers=csrf).status_code
    out['watchlist'] = client.get('/api/watchlist').json().get('total')
    out['wrong_passwords'] = [client.post('/api/auth/login', json={**person, 'password': 'wrong-password-here'}).status_code for _ in range(10)]
print('RESULT ' + json.dumps(out))
'''


class FreeHostingTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        service = yaml.safe_load(RECIPE.read_text())['services'][0]
        self.assertEqual(service['plan'], 'free')
        # Values the owner enters by hand, or that the host generates.
        supplied = {'DATABASE_URL': f'sqlite:///{self.folder}/free.db', 'CORS_ORIGINS': json.dumps([ORIGIN]),
                    'TRUSTED_HOSTS': '["api.example.com"]', 'PROXY_SHARED_SECRET': 'p' * 32, 'ERASURE_LEDGER_KEY': 'e' * 32,
                    'ERASURE_LEDGER_URL': f'sqlite:///{self.folder}/ledger.db'}
        self.env = {key: os.environ[key] for key in ('PATH', 'HOME', 'LANG') if key in os.environ}
        # Blank provider keys also stop a developer's own .env from being used.
        self.env.update({key: '' for key in ('TMDB_API_KEY', 'OMDB_API_KEY', 'YOUTUBE_API_KEY')})
        for item in service['envVars']:
            key = item['key']
            if 'value' in item:
                self.env[key] = item['value']
            elif item.get('generateValue'):
                self.env[key] = 'g' * 44
            else:
                self.assertIn(key, supplied, 'The recipe asks for a value this test does not know')
                self.env[key] = supplied[key]
        with closing(sqlite3.connect(self.folder / 'ledger.db')) as ledger:
            ledger.execute('CREATE TABLE erasure_receipts (erasure_key TEXT PRIMARY KEY, requested_at TEXT NOT NULL, signature TEXT NOT NULL)')

    def run_python(self, *args):
        return subprocess.run([sys.executable, *args], cwd=BACKEND, env=self.env, capture_output=True, text=True, timeout=60)

    def migrate(self):
        done = self.run_python('upgrade_database.py')
        self.assertEqual(done.returncode, 0, done.stderr)

    def visit(self):
        done = self.run_python('-c', VISIT)
        lines = [line for line in done.stdout.splitlines() if line.startswith('RESULT ')]
        self.assertTrue(lines, done.stderr[-3000:])
        return json.loads(lines[0][7:])

    def test_recipe_starts_and_serves_people_across_restarts(self):
        self.migrate()
        first = self.visit()
        self.assertEqual(first['ready'], 200)
        self.assertEqual(first['movies'][0], 200)
        self.assertGreater(first['movies'][1], 0)
        self.assertEqual((first['register'], first['save'], first['watchlist'], first['delete']), (201, 200, 1, 200))
        # Registering used one of the ten attempts allowed for this username.
        self.assertEqual(first['wrong_passwords'], [401] * 9 + [429])
        second = self.visit()
        self.assertEqual((second['ready'], second['movies']), (200, first['movies']))
        self.assertEqual(second['register'], 409)
        with closing(sqlite3.connect(self.folder / 'ledger.db')) as ledger:
            self.assertEqual(ledger.execute('SELECT count(*) FROM erasure_receipts').fetchone()[0], 2)

    def test_strict_redis_rule_remains_without_the_setting(self):
        self.migrate()
        self.env['SINGLE_INSTANCE'] = 'false'
        done = self.run_python('-c', VISIT)
        self.assertNotEqual(done.returncode, 0)
        self.assertIn('shared_auth_limits_configured', done.stderr)


class InProcessLimitTests(unittest.TestCase):
    def setUp(self):
        redis_store._local_windows.clear()
        self.addCleanup(redis_store._local_windows.clear)

    def test_limit_blocks_then_recovers(self):
        with patch.object(settings, 'SINGLE_INSTANCE', True), patch.object(settings, 'REDIS_URL', ''), \
                patch.object(redis_store.time, 'monotonic', return_value=100.0) as clock:
            allow = lambda: redis_store.sliding_window_allow('auth:a', 2, 60, required=True)
            self.assertEqual([allow()[0] for _ in range(3)], [True, True, False])
            self.assertEqual(allow()[1], 61)
            self.assertTrue(redis_store.sliding_window_allow('auth:b', 2, 60, required=True)[0])
            clock.return_value = 161.0
            self.assertTrue(allow()[0])

    def test_browsing_cannot_evict_sign_in_counters(self):
        with patch.object(settings, 'SINGLE_INSTANCE', True), patch.object(settings, 'REDIS_URL', ''):
            redis_store.sliding_window_allow('auth:target', 1, 600, required=True)
            for number in range(10_050):
                redis_store.sliding_window_allow(f'rate-limit:{number}', 5, 60, required=True)
            self.assertEqual(len(redis_store._local_windows['rate-limit']), 10_000)
            self.assertFalse(redis_store.sliding_window_allow('auth:target', 1, 600, required=True)[0])

    def test_configured_redis_outage_still_fails_closed(self):
        with patch.object(settings, 'SINGLE_INSTANCE', True), patch.object(settings, 'REDIS_URL', 'redis://shared:6379/0'), \
                patch.object(redis_store, 'get_redis_client', return_value=None):
            self.assertFalse(redis_store.admission_ready())
            with self.assertRaises(RuntimeError):
                redis_store.sliding_window_allow('auth:a', 2, 60, required=True)

    def test_several_processes_are_refused(self):
        with patch.object(settings, 'SINGLE_INSTANCE', True), patch.dict(os.environ, {'WEB_CONCURRENCY': '4'}):
            self.assertFalse(configuration_checks()['single_process'])


if __name__ == '__main__':
    unittest.main()
