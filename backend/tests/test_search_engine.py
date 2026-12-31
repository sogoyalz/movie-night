"""Search ranking, typo tolerance, story facts and related films."""
import os
os.environ.update(DATABASE_URL="sqlite://", REDIS_URL="", ENABLE_STARTUP_SYNC="false", ENABLE_RATE_LIMIT="false", TMDB_API_KEY="", OMDB_API_KEY="", YOUTUBE_API_KEY="")
import unittest
from datetime import date
from unittest import mock

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import enrich_film_details as enrich
from app.db.base import Base
from app.db.session import get_db
from app.models import Movie
from app.services import search_engine
from app.services.film_facts import film_facts, shorten, split_article
from app.services.search_engine import _edits, normalize
from main import app

FILMS = [
    ("alien", "Alien", 1979, ["Horror", "Science Fiction"], 60, {"directors": ["Ridley Scott"], "cast": ["Sigourney Weaver"], "franchise": "Alien"}),
    ("aliens", "Aliens", 1986, ["Action", "Science Fiction"], 50, {"directors": ["James Cameron"], "cast": ["Sigourney Weaver"], "franchise": "Alien"}),
    ("amelie", "Amélie", 2001, ["Comedy", "Romance"], 40, {"directors": ["Jean-Pierre Jeunet"], "cast": ["Audrey Tautou"]}),
    ("1917", "1917", 2019, ["War", "Drama"], 30, {"directors": ["Sam Mendes"]}),
    ("old-war", "The Little American", 1917, ["War"], 900, {"directors": ["Cecil B. DeMille"]}),
    ("spider", "Spider-Man", 2002, ["Action"], 80, {"directors": ["Sam Raimi"], "cast": ["Tobey Maguire"]}),
    ("gladiator", "Gladiator", 2000, ["Action", "Drama"], 70, {"directors": ["Ridley Scott"]}),
]


class SearchTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            for index, (slug, title, year, genres, popularity, credits) in enumerate(FILMS):
                facts = {"cast_roles": [{"name": "Sigourney Weaver", "character": "Ellen Ripley"}], "plot": "A crew wakes early."} if slug.startswith("alien") else {}
                db.add(Movie(tmdb_id=100 + index, slug=slug, title=title, release_date=date(year, 5, 1), status="released", genres=genres,
                    tmdb_popularity=popularity, overview="A stored story.", enrichment_data=credits, provider_metadata={"film_facts": facts} if facts else {}))
            db.add(Movie(tmdb_id=-3, slug="demo-gladiator", title="Gladiator", release_date=date(2027, 1, 1), status="announced", genres=["Action"], tmdb_popularity=999, provider_metadata={"catalog_source": "demo"}))
            db.commit()

        def database():
            with Session(self.engine) as db:
                yield db
        app.dependency_overrides[get_db] = database
        self.client = TestClient(app, base_url="http://localhost")

    def tearDown(self):
        app.dependency_overrides.pop(get_db, None)
        self.engine.dispose()

    def slugs(self, query, **params):
        response = self.client.get("/api/search", params={"q": query, **params})
        self.assertEqual(response.status_code, 200, response.text)
        return [item["slug"] for item in response.json()["items"]]

    def test_exact_title_ranks_above_a_more_popular_partial_match(self):
        self.assertEqual(self.slugs("alien")[:2], ["alien", "aliens"])
        self.assertEqual(self.slugs("1917"), ["1917", "old-war"])

    def test_people_characters_genres_and_decades_combine(self):
        self.assertEqual(self.slugs("ridley scott scary"), ["alien"])
        self.assertEqual(set(self.slugs("ripley")), {"alien", "aliens"})
        self.assertEqual(self.slugs("80s sci-fi"), ["aliens"])

    def test_accents_joined_words_and_typos_are_forgiven(self):
        self.assertEqual(self.slugs("amelie"), ["amelie"])
        self.assertEqual(self.slugs("AMÉLIE!"), ["amelie"])
        self.assertEqual(self.slugs("spiderman"), ["spider"])
        body = self.client.get("/api/search", params={"q": "gladaitor"}).json()
        self.assertEqual((body["corrected_query"], body["items"][0]["slug"]), ("gladiator", "gladiator"))

    def test_a_correction_prefers_a_word_that_completes_a_title(self):
        with Session(self.engine) as db:
            db.add(Movie(tmdb_id=500, slug="potter", title="Harry Potter", release_date=date(2001, 1, 1), status="released", genres=["Fantasy"]))
            for index in range(3):
                db.add(Movie(tmdb_id=600 + index, slug=f"peter-{index}", title=f"Peter {index}", release_date=date(2001, 1, 1), status="released", genres=["Drama"], enrichment_data={"cast": ["Harry Peters"]}))
            db.commit()
        self.assertEqual(self.client.get("/api/search", params={"q": "harry poter"}).json()["corrected_query"], "harry potter")

    def test_unknown_and_symbol_queries_return_nothing_safely(self):
        for query in ("zzzz_no_match", "%", "_", "\\", "' OR 1=1 --", "🎬"):
            self.assertEqual(self.slugs(query), [], query)
        self.assertEqual(self.client.get("/api/search", params={"q": "x" * 201}).status_code, 422)

    def test_demo_entries_do_not_duplicate_the_real_film(self):
        self.assertEqual(self.slugs("gladiator"), ["gladiator"])

    def test_filters_sorting_and_pages_apply_to_ranked_results(self):
        self.assertEqual(self.slugs("sigourney weaver", genre="Horror"), ["alien"])
        self.assertEqual(self.slugs("ridley scott", sort="release"), ["gladiator", "alien"])
        self.assertEqual(self.slugs("alien", page_size=1, page=2), ["aliens"])

    def test_instant_search_offers_people(self):
        body = self.client.get("/api/search/instant", params={"q": "ridley"}).json()
        self.assertEqual(body["people"], [{"name": "Ridley Scott", "roles": ["Director"], "film_count": 2}])
        self.assertEqual({item["slug"] for item in body["items"]}, {"alien", "gladiator"})

    def add_moonstruck(self):
        with Session(self.engine) as db:
            db.add(Movie(tmdb_id=999, slug="moonstruck", title="Moonstruck", release_date=date(1987, 1, 1), status="released", genres=["Romance"]))
            db.commit()

    def test_catalog_changes_rebuild_the_index_without_making_searches_wait(self):
        self.assertEqual(self.slugs("moonstruck"), [])
        self.add_moonstruck()
        waiting = []
        with mock.patch.object(search_engine, "RECHECK_SECONDS", 0), mock.patch.object(search_engine, "Thread") as thread:
            thread.side_effect = lambda target, args, **_: waiting.append(lambda: target(*args)) or mock.Mock()
            search_engine._INDEXES[self.engine].rebuild_after = 0
            self.assertEqual(self.slugs("moonstruck"), [])
            self.assertEqual(self.slugs("alien")[0], "alien")
            self.assertEqual(len(waiting), 1)  # one rebuild, however many searches arrive
            waiting[0]()
            self.assertEqual(self.slugs("moonstruck"), ["moonstruck"])

    def test_rebuilds_are_spaced_out_and_a_failed_one_keeps_the_old_index(self):
        self.slugs("alien")
        self.add_moonstruck()
        cached = search_engine._INDEXES[self.engine]
        with mock.patch.object(search_engine, "RECHECK_SECONDS", 0), mock.patch.object(search_engine, "Thread") as thread:
            cached.rebuild_after = float("inf")
            self.slugs("alien")
            thread.assert_not_called()
        cached.rebuilding = True
        with mock.patch.object(search_engine, "_build", side_effect=RuntimeError("database away")), self.assertLogs(search_engine.logger, "ERROR"):
            search_engine._rebuild(self.engine, (0,))
        self.assertFalse(cached.rebuilding)
        self.assertEqual(self.slugs("alien")[0], "alien")

    def test_finished_words_and_loose_genre_words_stay_literal(self):
        with Session(self.engine) as db:
            def film(number, title, overview, genres, cast=()):
                db.add(Movie(tmdb_id=700 + number, slug=f"film-{number}", title=title, release_date=date(2010, 1, 1), status="released", genres=genres,
                    tmdb_popularity=900 if cast else 1, overview=overview, enrichment_data={"cast": list(cast)}))
            film(0, "Verbal", "A crime story.", ["Crime"], ["Kevin Spacey"])
            film(1, "Orbit Job", "A heist in deep space.", ["Adventure"])
            for number in range(2, 6):
                film(number, f"Job {number}", "A heist.", ["Crime"])
            db.commit()
        self.assertEqual(self.slugs("space heist"), ["film-1"])
        self.assertIn("film-0", self.slugs("kevin space"))

    def test_search_hydrates_only_the_requested_page(self):
        self.slugs("alien")
        statements = []
        event.listen(self.engine, "before_cursor_execute", lambda *args: statements.append(args[2]))
        self.slugs("alien", page_size=1)
        self.assertFalse([sql for sql in statements if "movies.overview" in sql and "IN (" not in sql])

    def test_related_films_explain_the_connection(self):
        movie_id = self.client.get("/api/movies/slug/alien").json()["id"]
        related = self.client.get(f"/api/movies/{movie_id}/related").json()
        self.assertEqual((related[0]["slug"], related[0]["reason"]), ("aliens", "Also Alien"))
        self.assertIn(("gladiator", "Directed by Ridley Scott"), [(item["slug"], item["reason"]) for item in related])
        self.assertNotIn("alien", [item["slug"] for item in related])
        self.assertNotIn("demo-gladiator", [item["slug"] for item in related])
        self.assertEqual(self.client.get("/api/movies/9999/related").status_code, 404)

    def test_homepage_prefers_sourced_films_to_demo_entries(self):
        home = self.client.get("/api/movies/home").json()
        self.assertNotIn("demo-gladiator", str(home))
        with Session(self.engine) as db:
            db.query(Movie).filter(Movie.tmdb_id > 0).delete()
            db.commit()
        self.assertEqual([item["slug"] for item in self.client.get("/api/movies/home").json()["trending"]], ["demo-gladiator"])

    def test_detail_exposes_stored_facts(self):
        facts = self.client.get("/api/movies/slug/alien").json()["facts"]
        self.assertEqual(facts["cast_roles"], [{"name": "Sigourney Weaver", "character": "Ellen Ripley"}])
        self.assertEqual(facts["plot"], "A crew wakes early.")
        self.assertEqual(self.client.get("/api/movies/slug/1917").json()["facts"]["cast_roles"], [])


class FilmFactTests(unittest.TestCase):
    def test_malformed_facts_are_dropped(self):
        facts = film_facts({"film_facts": {"cast_roles": [None, {"name": 4}, {"name": "A", "character": 3}], "budget_usd": "9", "producers": "x",
                                           "article_url": "javascript:alert(1)"}})
        self.assertEqual(facts["cast_roles"], [{"name": "A", "character": None}])
        self.assertEqual((facts["budget_usd"], facts["producers"], facts["article_url"]), (None, [], None))
        self.assertEqual(film_facts(None)["cast_roles"], [])

    def test_article_splits_into_introduction_and_plot(self):
        summary, plot = split_article("An intro ().\nMore.\n\n== Plot ==\nIt begins.\n\n=== Later ===\nIgnored.\n== Cast ==\nPeople.")
        self.assertEqual((summary, plot), ("An intro.\n\nMore.", "It begins."))
        self.assertEqual(split_article(""), (None, None))

    def test_excerpts_end_on_a_sentence(self):
        self.assertEqual(shorten("One sentence here. Another sentence follows on.", 30), "One sentence here.")

    def test_edit_distance_and_normalization(self):
        self.assertEqual([_edits("avatr", "avatar", 2), _edits("teh", "the", 2), _edits("abc", "xyz", 1)], [1, 1, 2])
        self.assertEqual(normalize("Amélie’s Straße—№1"), normalize("amelies strasse no1"))


class EnrichmentTests(unittest.TestCase):
    ENTITY = {"id": "Q1", "descriptions": {"en": {"value": "1979 film"}}, "sitelinks": {"enwiki": {"title": "Alien (film)"}}, "claims": {
        "P57": [{"mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q2"}}}}],
        "P161": [{"mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q3"}}},
                  "qualifiers": {"P453": [{"snaktype": "value", "datavalue": {"value": {"id": "Q4"}}}]}}],
        "P444": [{"mainsnak": {"snaktype": "value", "datavalue": {"value": value}}, "qualifiers": {"P447": [{"datavalue": {"value": {"id": "Q105584"}}}]}}
                 for value in ("93%", "8.6/10")],
        "P2130": [{"mainsnak": {"snaktype": "value", "datavalue": {"value": {"amount": "+11000000", "unit": enrich.USD}}}}]}}
    NAMES = {"Q2": "Ridley Scott", "Q3": "Sigourney Weaver", "Q4": "Ellen Ripley"}

    def test_facts_fill_gaps_without_replacing_stored_credits(self):
        movie = Movie(tmdb_id=1, title="Alien", enrichment_data={"directors": ["Stored Director"]}, provider_metadata={"imdb_id": "tt1"})
        credits, metadata = enrich.build_update(movie, self.ENTITY, self.NAMES, "Intro.")
        self.assertEqual((credits["directors"], credits["cast"]), (["Stored Director"], ["Sigourney Weaver"]))
        self.assertEqual((metadata["imdb_id"], metadata["rotten_tomatoes"]), ("tt1", "93%"))
        facts = film_facts(metadata)
        self.assertEqual((facts["cast_roles"], facts["budget_usd"]), ([{"name": "Sigourney Weaver", "character": "Ellen Ripley"}], 11000000))
        self.assertEqual((facts["summary"], facts["plot"]), ("Intro.", None))
        self.assertEqual(facts["article_url"], "https://en.wikipedia.org/wiki/Alien_(film)")

    def test_ambiguous_identifiers_are_not_matched(self):
        rows = [{"id": {"value": "7"}, "film": {"value": f"http://x/{q}"}} for q in ("Q1", "Q2")] + [{"id": {"value": "8"}, "film": {"value": "http://x/Q3"}}]
        films = [Movie(id=1, tmdb_id=7), Movie(id=2, tmdb_id=8), Movie(id=3, tmdb_id=-9, provider_metadata={"wikidata_id": "Q9"}), Movie(id=4, tmdb_id=-1)]
        with mock.patch.object(enrich, "get_json", return_value={"results": {"bindings": rows}}):
            self.assertEqual(enrich.match_films(films), {2: "Q3", 3: "Q9"})


if __name__ == "__main__":
    unittest.main()
