"""The daily film to guess."""
from tests import test_explore as explore

import unittest
from datetime import date, timedelta
from unittest.mock import patch

from sqlalchemy.orm import Session

from app.models import Movie
from app.services import daily_film

M, DAY = explore.M, date(2027, 3, 4)


class DailyFilmTests(unittest.TestCase):
    tearDown, add, get = explore.ExploreTests.tearDown, explore.ExploreTests.add, explore.ExploreTests.get

    def setUp(self):
        explore.ExploreTests.setUp(self)
        daily_film._chosen.clear()
        clock = patch.object(daily_film, "today", lambda: DAY)
        clock.start(); self.addCleanup(clock.stop)
        clock = patch("app.api.explore.today", lambda: DAY)
        clock.start(); self.addCleanup(clock.stop)

    def test_the_film_is_well_known_and_the_answer_stays_hidden(self):
        self.add("Obscure", facts={"box_office_usd": 2 * M})
        self.add("Big Hit", date(1994, 6, 1), {"box_office_usd": 400 * M, "set_in": ["Paris"], "composers": ["Sam Sound"]}, directors=["Dee Rector"], cast=["Zoe Star", "Al Actor Jr."])
        opening = self.get("/daily-film")
        self.assertEqual((opening["number"], opening["tries"]), (63, 6))
        self.assertNotIn("Big Hit", str(opening))
        self.assertEqual(opening["clues"], ["It came out in the 1990s. Drama.", "It is set in Paris.", "It earned $400M.", "The music is by Sam Sound.", "It stars Zoe Star and Al Actor Jr."])
        self.assertEqual(self.get("/daily-film/answer")["title"], "Big Hit")

    def test_a_guess_says_how_close_it_was(self):
        self.add("Big Hit", date(1994, 6, 1), {"box_office_usd": 400 * M}, directors=["Dee Rector"])
        self.add("Other", date(2001, 6, 1), directors=["Dee Rector"])
        near = self.get("/daily-film/guess", movie_id=self.ids["Other"])
        self.assertEqual((near["correct"], near["year"], near["genres"], near["people"]), (False, "earlier", ["Drama"], ["Dee Rector"]))
        self.assertTrue(self.get("/daily-film/guess", movie_id=self.ids["Big Hit"])["correct"])
        self.get("/daily-film/guess", 404, movie_id=9999)

    def test_a_clue_never_says_the_title(self):
        self.add("Casablanca", facts={"box_office_usd": 400 * M, "set_in": ["Casablanca"]})
        self.assertNotIn("Casablanca", str(self.get("/daily-film")))

    def test_only_today_and_yesterday_are_open(self):
        self.add("Big Hit", facts={"box_office_usd": 400 * M})
        self.get("/daily-film", day=str(DAY - timedelta(days=1)))
        for day in (DAY + timedelta(days=1), DAY - timedelta(days=2)):
            for path in ("/daily-film", "/daily-film/answer"):
                self.get(path, 404, day=str(day))

    def test_the_film_holds_all_day_and_does_not_return_soon(self):
        for number in range(200):
            self.add(f"Hit {number}", facts={"box_office_usd": 400 * M})
        with Session(self.engine) as db:
            for movie in db.query(Movie): movie.created_at = daily_film.datetime(2026, 1, 1)
            db.commit()
            seen = []
            for ahead in range(40):
                daily_film._chosen.clear()
                seen.append(daily_film.film_for(db, DAY + timedelta(days=ahead)).id)
            self.assertGreaterEqual(len(set(seen)), 39)
            daily_film._chosen.clear()
        self.add("Added at noon", facts={"box_office_usd": 900 * M})
        with Session(self.engine) as db:
            db.get(Movie, self.ids["Added at noon"]).created_at = daily_film.datetime(2027, 3, 4, 12)
            db.commit()
            self.assertEqual(daily_film.film_for(db, DAY).id, seen[0])


if __name__ == "__main__":
    unittest.main()
