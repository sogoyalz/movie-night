import json
import re
import unittest
from datetime import date
from typing import get_args

import test_accounts as accounts
from app.models import Movie
from app.models.ai import MoviePredictionSnapshot
from app.schemas.assistant import Genre
from app.services.ai_foundation import ensure_ai_foundation
from app.services.bootstrap import seed_database_if_empty
from app.services.bundled_catalog import CATALOG, bundled_movies
from app.services.catalog_assistant import movie_runtime
from app.services.mock_data import SEEDED_MOVIE_SLUGS


class BundledCatalogTests(unittest.TestCase):
    setUp = accounts.AccountTests.setUp
    tearDown = accounts.AccountTests.tearDown

    def test_every_film_supports_every_filter(self):
        payload = json.loads(CATALOG.read_text(encoding="utf-8"))
        films = payload["films"]
        self.assertEqual(payload["license"], "CC0-1.0")
        self.assertGreater(len(films), 700)
        for key in ("qid", "slug"):
            self.assertEqual(len({film[key] for film in films}), len(films))
        for film in films:
            with self.subTest(film["title"]):
                self.assertTrue(film["title"].strip())
                self.assertRegex(film["qid"], r"^Q[1-9]\d*$")
                self.assertRegex(film["slug"], r"^[a-z0-9-]+$")
                self.assertTrue(45 <= film["runtime"] <= 300)
                self.assertTrue(film["genres"] and set(film["genres"]) <= set(get_args(Genre)))
                self.assertTrue(all(re.fullmatch(r"[a-z]{2}", code) for code in film["languages"]) and film["languages"])
                self.assertTrue(date(1890, 1, 1) < date.fromisoformat(film["release_date"]) <= date.fromisoformat(payload["retrieved"]))

    def test_empty_database_gets_real_films_without_invented_numbers(self):
        for movie in self.db.query(Movie).all():
            self.db.delete(movie)
        self.db.commit()
        seed_database_if_empty(self.db)
        ensure_ai_foundation(self.db)
        count = self.db.query(Movie).count()
        seed_database_if_empty(self.db)
        self.assertEqual(self.db.query(Movie).count(), count)
        self.assertEqual(count, len(bundled_movies()))
        self.assertEqual(self.db.query(MoviePredictionSnapshot).count(), 0)
        shared = self.db.query(Movie).filter(Movie.slug.in_(SEEDED_MOVIE_SLUGS)).first()
        self.assertIsNotNone(shared, "At least one demo title should also exist as a real film")
        self.assertIsNotNone(movie_runtime(shared))
        response = self.alice.get(f"/api/movies/slug/{shared.slug}")
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        # Demo streaming services, forecasts and views must not leak into real records.
        self.assertEqual(body["streaming_on"], [])
        self.assertEqual((body["buzz_score"], body["predicted_opening_weekend_usd"]), (0, 0))
        self.assertEqual(body["field_sources"]["title"], "sourced")
        self.assertFalse(any("demo" in warning for warning in body["warnings"]))
        home = self.alice.get("/api/movies/home").json()
        self.assertEqual((len(home["trending"]), len(home["released"])), (6, 4))


if __name__ == "__main__":
    unittest.main()
