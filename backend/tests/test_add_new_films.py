import os
os.environ.update(ENVIRONMENT='development', DATABASE_URL='sqlite://', REDIS_URL='', ENABLE_STARTUP_SYNC='false', ENABLE_JOB_WORKER='false', ENABLE_RATE_LIMIT='false', TMDB_API_KEY='', OMDB_API_KEY='', YOUTUBE_API_KEY='', )
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

import add_new_films
from app.db.base import Base
from app.models.movie import Movie

TODAY = date.today()
SOON = (TODAY + timedelta(days=30)).isoformat()


def film(film_id, title, released=SOON, **extra):
    return {"id": film_id, "title": title, "release_date": released, "popularity": 50, "vote_count": 100, "overview": "A story.",
            "poster_path": "/p.jpg", "backdrop_path": "/b.jpg", "genres": [{"name": "Drama"}], "runtime": 100,
            "original_language": "en", "credits": {"cast": [{"name": "Ada Actor"}], "crew": []}, "external_ids": {}, **extra}


class AddNewFilmsTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)

    def store(self, film_id, title, released, status, **extra):
        self.db.add(Movie(tmdb_id=film_id, slug=f"stored-{abs(film_id)}", title=title, release_date=released, status=status, genres=["Drama"], **extra))
        self.db.commit()

    def run_job(self, films, apply=True):
        catalog = {item["id"]: item for item in films}

        def get(path, **params):
            if path == "discover/movie":
                coming = params["primary_release_date.gte"] > TODAY.isoformat()
                return {"results": [item for item in films if (item["release_date"] > TODAY.isoformat()) == coming], "total_pages": 1}
            if int(path.split("/")[1]) not in catalog:
                raise RuntimeError("TMDB request failed with HTTP 404")
            return catalog[int(path.split("/")[1])]
        with patch("app.services.tmdb._tmdb_get", side_effect=get), patch("builtins.print"):
            add_new_films.run(self.db, apply)
        return {movie.title: movie for movie in self.db.scalars(select(Movie))}

    def test_adds_a_film_once_with_its_details(self):
        new = film(7, "New Film", external_ids={"imdb_id": "tt1234567", "wikidata_id": "nonsense"}, belongs_to_collection={"name": "Space Saga Collection"})
        self.run_job([new])
        movies = self.run_job([new])
        self.assertEqual(list(movies), ["New Film"])
        movie = movies["New Film"]
        self.assertEqual((movie.slug, movie.status, movie.enrichment_data["franchise"]), ("new-film", "upcoming", "Space Saga"))
        self.assertEqual(movie.provider_metadata["imdb_id"], "tt1234567")
        self.assertNotIn("wikidata_id", movie.provider_metadata)

    def test_report_only_saves_nothing(self):
        self.store(3, "Waiting", TODAY - timedelta(days=1), "upcoming")
        movies = self.run_job([film(7, "New Film")], apply=False)
        self.assertEqual(list(movies), ["Waiting"])
        self.assertEqual(movies["Waiting"].status, "upcoming")

    def test_leaves_out_films_already_stored_under_another_id(self):
        self.store(-5, "Same Name", TODAY + timedelta(days=30), "upcoming")
        self.store(-6, "Other Title", TODAY + timedelta(days=30), "upcoming", provider_metadata={"imdb_id": "tt7654321"})
        movies = self.run_job([film(7, "same name"), film(8, "Translated Title", external_ids={"imdb_id": "tt7654321"})])
        self.assertEqual(set(movies), {"Same Name", "Other Title"})

    def test_leaves_out_weak_entries(self):
        past = (TODAY - timedelta(days=10)).isoformat()
        movies = self.run_job([film(1, "Adult", adult=True), film(2, "Short", runtime=12), film(3, "Unknown", popularity=1),
            film(4, "No Poster", poster_path=None), film(5, "No Cast", credits={"cast": []}), film(6, "No Votes", past, vote_count=2)])
        self.assertEqual(movies, {})

    def test_same_title_gets_its_own_address_and_a_run_is_limited(self):
        self.db.add(Movie(tmdb_id=90, slug="remake", title="Remake", release_date=date(1980, 1, 1), status="released", genres=[]))
        self.db.commit()
        with patch.object(add_new_films, "MOST_PER_RUN", 2):
            movies = self.run_job([film(1, "Remake", popularity=90), film(2, "Second", popularity=80), film(3, "Third", popularity=70)])
        self.assertEqual(set(movies), {"Remake", "Second"})
        self.assertEqual({movie.slug for movie in self.db.scalars(select(Movie))}, {"remake", f"remake-{SOON[:4]}", "second"})

    def test_updates_unreleased_films_and_protects_released_ones(self):
        later = (TODAY + timedelta(days=300)).isoformat()
        self.store(1, "Delayed", TODAY + timedelta(days=5), "upcoming", overview="Ours.")
        self.store(2, "Out Now", TODAY - timedelta(days=1), "upcoming")
        self.store(3, "Old", date(1999, 1, 1), "released")
        self.store(4, "Wrong Match", TODAY + timedelta(days=5), "upcoming")
        self.store(-9, "No Provider", TODAY - timedelta(days=1), "upcoming")
        movies = self.run_job([film(1, "Delayed", later), film(3, "Old"), film(4, "Something Else", later)])
        self.assertEqual((movies["Delayed"].release_date.isoformat(), movies["Delayed"].status, movies["Delayed"].overview), (later, "announced", "Ours."))
        self.assertTrue(movies["Delayed"].poster_url.endswith("/p.jpg"))
        self.assertEqual((movies["Out Now"].status, movies["No Provider"].status), ("released", "released"))
        self.assertEqual((movies["Old"].release_date.year, movies["Old"].tmdb_popularity), (1999, 50))
        self.assertEqual(movies["Wrong Match"].release_date, TODAY + timedelta(days=5))
        self.assertNotIn("Something Else", movies)
