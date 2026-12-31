"""People profiles, box office charts and the Reel."""
import os
os.environ.update(DATABASE_URL="sqlite://", REDIS_URL="", ENABLE_STARTUP_SYNC="false", ENABLE_RATE_LIMIT="false", TMDB_API_KEY="", OMDB_API_KEY="", YOUTUBE_API_KEY="")
import unittest
from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.models import Movie
from main import app

M = 1_000_000


class ExploreTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.ids = {}

        def database():
            with Session(self.engine) as db:
                yield db
        app.dependency_overrides[get_db] = database
        self.client = TestClient(app, base_url="http://localhost")

    def tearDown(self):
        app.dependency_overrides.pop(get_db, None)
        self.engine.dispose()

    def add(self, title, released=date(2000, 5, 1), facts=None, number=None, **credits):
        with Session(self.engine) as db:
            movie = Movie(tmdb_id=number or 100 + len(self.ids), slug=title.lower().replace(" ", "-"), title=title, release_date=released, status="released", genres=["Drama"],
                backdrop_url="https://image.tmdb.org/t/p/w780/x.jpg", tmdb_popularity=10, enrichment_data=credits, provider_metadata={"film_facts": facts or {}})
            db.add(movie)
            db.commit()
            self.ids[title] = movie.id

    def get(self, path, status=200, **params):
        response = self.client.get(f"/api{path}", params=params)
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    def test_film_addresses_cover_real_films_only(self):
        self.add("Real Film")
        self.add("Demo Film", number=-5)
        found = self.get("/film-addresses")
        self.assertEqual([film["slug"] for film in found], ["real-film"])
        self.assertRegex(found[0]["changed"], r"^\d{4}-\d\d-\d\dT")

    def test_person_profile_gathers_every_job(self):
        self.add("First", date(1990, 1, 1), {"cast_roles": [{"name": "Zoë Star", "character": "The Pilot"}], "box_office_usd": 5 * M}, directors=["Dee Rector"])
        self.add("Second", date(2005, 1, 1), {"producers": ["Zoe Star"], "box_office_usd": 7 * M, "composers": ["Sam Sound"]}, directors=["Dee Rector"])
        self.add("Unrelated", directors=["Someone Else"])
        person = self.get("/people", name="zoe star")
        self.assertEqual([(film["title"], film["jobs"], film["character"]) for film in person["films"]], [("Second", ["Producer"], None), ("First", ["Cast"], "The Pilot")])
        self.assertEqual((person["box_office_usd"], person["box_office_films"], person["film_count"]), (12 * M, 2, 2))
        self.assertEqual(person["collaborators"], [{"name": "Dee Rector", "role": "Director", "film_count": 2}])
        self.assertEqual(self.get("/people", name="Sam Sound")["roles"], ["Composer"])
        self.get("/people", 404, name="Nobody Known")

    def test_related_reason_names_the_right_job(self):
        self.add("Acted", cast=["Zoe Star"])
        self.add("Produced", facts={"producers": ["Zoe Star"]})
        related = self.get(f"/movies/{self.ids['Acted']}/related")
        self.assertNotIn("With Zoe Star", [film["reason"] for film in related])

    def test_box_office_charts_and_ranks(self):
        self.add("Small Hit", date(1999, 1, 1), {"budget_usd": 1 * M, "box_office_usd": 60 * M})
        self.add("Giant", date(1999, 6, 1), {"budget_usd": 200 * M, "box_office_usd": 900 * M})
        self.add("Typing Mistake", date(2001, 1, 1), {"budget_usd": 200_000, "box_office_usd": 100 * M})
        self.add("Coming", date.today() + timedelta(days=90), {"budget_usd": 500 * M})
        self.add("No Figures")
        charts = self.get("/box-office")
        self.assertEqual([film["title"] for film in charts["top_earners"]], ["Giant", "Typing Mistake", "Small Hit"])
        self.assertEqual([(film["title"], film["multiple"]) for film in charts["best_returns"]], [("Small Hit", 60), ("Giant", 4.5)])
        self.assertEqual([(film["year"], film["title"]) for film in charts["yearly_winners"]], [(2001, "Typing Mistake"), (1999, "Giant")])
        self.assertNotIn("Coming", [film["title"] for film in charts["biggest_budgets"]])
        small = self.get(f"/box-office/film/{self.ids['Small Hit']}")
        self.assertEqual((small["rank"], small["ranked_films"], small["year_rank"], small["year_films"]), (3, 3, 2, 2))
        self.assertIsNone(self.get(f"/box-office/film/{self.ids['No Figures']}")["rank"])

    def test_collections_gather_films_by_one_detail(self):
        for number in range(3):
            self.add(f"Heist {number}", date(1990 + number, 1, 1), {"subjects": ["bank robbery"], "set_in": ["Paris"]}, directors=["Dee Rector"])
        self.add("Elsewhere", facts={"subjects": ["romance"], "set_in": ["Paris"]})
        found = self.get("/collections/theme", name="Bank Robbery", sort="newest")
        self.assertEqual([film["title"] for film in found["films"]], ["Heist 2", "Heist 1", "Heist 0"])
        self.assertEqual((found["name"], found["film_count"], found["first_year"], found["last_year"]), ("bank robbery", 3, 1990, 1992))
        self.assertEqual(found["related"], [{"kind": "set-in", "name": "Paris", "film_count": 3}])
        self.assertEqual(found["directors"], [{"name": "Dee Rector", "film_count": 3}])
        shelves = {shelf["kind"]: shelf["items"] for shelf in self.get("/collections")}
        self.assertEqual([(item["name"], item["film_count"]) for item in shelves["set-in"]], [("Paris", 4)])
        self.assertEqual([item["name"] for item in shelves["theme"]], ["bank robbery"])
        self.get("/collections/theme", 404, name="nothing like this")
        self.get("/collections/plot", 422, name="Paris")

    def test_filter_menus_can_be_left_out_and_follow_changes(self):
        self.add("First", studios=["Lantern"])
        self.assertEqual(self.get("/movies/browse")["facets"]["studios"], ["Lantern"])
        self.assertEqual(self.get("/movies/browse", facets=False)["facets"]["studios"], [])
        self.add("Second", studios=["Umbrella"])
        reply = self.get("/movies/browse", studio="Umbrella")
        self.assertEqual((reply["total"], reply["facets"]["studios"]), (1, ["Lantern", "Umbrella"]))

    def test_reel_shows_each_film_once_in_a_steady_order(self):
        for number in range(20):
            self.add(f"Film {number}")
        self.add("Not Out", date.today() + timedelta(days=5))
        seen, page = [], 1
        while page:
            reply = self.get("/reel", seed=4, page=page)
            seen += [film["title"] for film in reply["items"]]
            page = reply["next_page"]
        self.assertEqual(sorted(seen), sorted(f"Film {number}" for number in range(20)))
        self.assertEqual([film["title"] for film in self.get("/reel", seed=4)["items"]], seen[:8])
        self.assertNotEqual([film["title"] for film in self.get("/reel", seed=5)["items"]], seen[:8])
        self.assertEqual(self.get("/reel", genre="Horror")["items"], [])

    def test_reel_facts_are_worded_from_records(self):
        recent = date.today() - timedelta(days=30)
        cases = {
            "Hit": (date(1990, 1, 1), {"budget_usd": 11_500_000, "box_office_usd": 426_600_000}, "Made for $11.5M. Earned $426.6M."),
            "Flop": (date(1990, 1, 1), {"budget_usd": 90 * M, "box_office_usd": 20 * M}, "Cost $90M. Took only $20M at the box office."),
            "Still Showing": (recent, {"budget_usd": 90 * M, "box_office_usd": 20 * M}, None),
            "Prize": (date(1990, 1, 1), {"awards": ["Some Award", "Academy Award for Best Picture"]}, "Winner of the Academy Award for Best Picture."),
            "The Thing": (date(1982, 1, 1), {"based_on": ["The Thing", "Who Goes There?"]}, "Based on Who Goes There?"),
            "Places": (date(1990, 1, 1), {"filming_locations": ["Rome", "Oslo", "Lima", "Cairo"]}, "Filmed on location: Rome, Oslo and Lima."),
        }
        for title, (released, facts, _) in cases.items():
            self.add(title, released, facts)
        self.assertEqual({film["title"]: film["hook"] for film in self.get("/reel")["items"]}, {title: hook for title, (*_, hook) in cases.items()})
