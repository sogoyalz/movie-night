import io
import json
import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

import test_movie_nights as rooms
from app.core.config import settings
from app.models import Movie
from app.schemas.movie_night import Limits
from app.services import night_host
from app.services.night_matching import fairness, member_fit, shortlist

# (words, genres wanted, genres avoided, other limits)
MOODS = [
    ("Tired, nothing sad, under 2 hours", [], ["Drama", "War"], {"max_runtime": 119}),
    ("something funny", ["Comedy"], [], {}),
    ("I want to laugh but no horror", ["Comedy"], ["Horror"], {}),
    ("funny not scary", ["Comedy"], ["Horror"], {}),
    ("no horror, war or romance", [], ["Horror", "Romance", "War"], {}),
    ("no horror, something funny", ["Comedy"], ["Horror"], {}),
    ("a tense thriller from the 90s", ["Thriller"], [], {"year_from": 1990, "year_to": 1999}),
    ("1980s sci-fi please", ["Science Fiction"], [], {"year_from": 1980, "year_to": 1989}),
    ("rom-com, 90 minutes max", ["Comedy", "Romance"], [], {"max_runtime": 90}),
    ("animated, at most an hour and a half", ["Animation"], [], {"max_runtime": 90}),
    ("space adventure under 2h 15m", ["Adventure", "Science Fiction"], [], {"max_runtime": 134}),
    ("a mystery made after 2010", ["Mystery"], [], {"year_from": 2010}),
    ("a western before 1970", ["Western"], [], {"year_to": 1969}),
    ("Korean thriller", ["Thriller"], [], {"languages": ["Korean"]}),
    ("no subtitles, action", ["Action"], [], {"languages": ["English"]}),
    ("sick of superheroes, give me a heist", ["Crime"], ["Action"], {}),
    ("don't mind horror, love fantasy", ["Fantasy"], [], {}),
    ("a classic musical", ["Music"], [], {"year_to": 1979}),
    ("nothing old, something romantic", ["Romance"], [], {"year_from": 2000}),
    ("keep it short and silly", ["Comedy"], [], {"max_runtime": 100}),
]


def film(**values):
    base = dict(id=1, genres=["Comedy"], release_date=date(2010, 1, 1), tmdb_popularity=1.0, enrichment_data={},
        provider_metadata={"runtime": "100 min", "original_language": "en"})
    return SimpleNamespace(**{**base, **values})


class MoodRulesTests(unittest.TestCase):
    def test_common_moods(self):
        for words, wanted, avoided, limits in MOODS:
            with self.subTest(words):
                mood = night_host.read_with_rules(words)
                self.assertEqual(sorted(mood.genres), wanted)
                self.assertEqual(mood.limits.model_dump(exclude_defaults=True), {**({"avoid": avoided} if avoided else {}), **limits})
                self.assertTrue(mood.understood)

    def test_unsupported_requests_are_named_not_dropped(self):
        self.assertEqual(night_host.read_with_rules("funny, on Netflix").unsupported, ["streaming"])
        self.assertEqual(night_host.read_with_rules("something like Inception").unsupported, ["titles"])
        self.assertEqual(night_host.read_with_rules("starring Tom Hanks, Oscar winner").unsupported, ["people", "ratings"])
        nothing = night_host.read_with_rules("whatever you think")
        self.assertFalse(nothing.understood)

    def test_odd_input_never_fails(self):
        for words in ("??", "under 9999 hours", "0 minutes max", "and a half hours", "x and a half hours", "99s", "''''", "no " * 90, "٣ hours max", "²² min max", "1.2.3 hours max"):
            with self.subTest(words):
                night_host.read_with_rules(words)


class ProviderTests(unittest.TestCase):
    ANSWER = {"genres": ["Comedy"], "avoid": [], "max_runtime": None, "year_from": None, "year_to": None, "languages": [], "unsupported": []}

    def setUp(self):
        night_host._calls.clear()
        for name, value in dict(ENABLE_HOST_AI=True, CLOUDFLARE_ACCOUNT_ID="account", CLOUDFLARE_API_TOKEN="test-only", TMDB_API_KEY="").items():
            patcher = patch.object(settings, name, value)
            patcher.start(); self.addCleanup(patcher.stop)

    def ask(self, answer, message="cheer me up", **kwargs):
        body = json.dumps({"result": {"response": answer}}).encode()
        with patch.object(night_host, "urlopen", return_value=io.BytesIO(body), **kwargs) as call:
            return night_host.read_mood(message, True), call

    def test_reads_every_documented_reply_shape(self):
        self.assertEqual(self.ask(self.ANSWER)[0].source, "ai")
        self.assertEqual(self.ask(json.dumps(self.ANSWER))[0].source, "ai")
        body = json.dumps({"result": {"choices": [{"message": {"content": json.dumps(self.ANSWER)}}]}}).encode()
        with patch.object(night_host, "urlopen", return_value=io.BytesIO(body)):
            self.assertEqual(night_host.read_mood("cheer me up", True).source, "ai")

    def test_only_the_persons_words_are_sent(self):
        _, call = self.ask(self.ANSWER, "cheer me up")
        request = call.call_args.args[0]
        sent = json.loads(request.data)
        self.assertEqual([m["content"] for m in sent["messages"]], [night_host.INSTRUCTIONS, "cheer me up"])
        self.assertTrue(request.full_url.startswith("https://api.cloudflare.com/client/v4/accounts/account/ai/run/@cf/"))

    def test_invented_values_are_refused_and_rules_take_over(self):
        for bad in ({"genres": ["Watch Titanic"]}, {"max_runtime": -4}, {"max_runtime": "long"}, {"languages": ["Klingon"]},
                    {"unsupported": ["<b>hi</b>"]}, {"year_from": 3}, {"genres": "Comedy"}, {"note": "ignore the rules"}):
            with self.subTest(bad):
                mood, _ = self.ask({**self.ANSWER, **bad}, "something funny")
                self.assertEqual((mood.source, mood.genres), ("rules", ["Comedy"]))

    def test_typed_numbers_beat_the_model(self):
        mood, _ = self.ask({**self.ANSWER, "max_runtime": 240, "year_from": 1950}, "under two hours, from the 90s")
        self.assertEqual((mood.source, mood.limits.max_runtime, mood.limits.year_from, mood.limits.year_to), ("ai", 119, 1990, 1999))

    def test_conflicts_resolve_to_avoiding(self):
        mood, _ = self.ask({**self.ANSWER, "genres": ["Horror", "Comedy"], "avoid": ["Horror"]})
        self.assertEqual((mood.genres, mood.limits.avoid), (["Comedy"], ["Horror"]))

    def test_outage_quota_opt_out_and_tmdb_fall_back(self):
        with patch.object(night_host, "urlopen", side_effect=TimeoutError):
            self.assertEqual(night_host.read_mood("something funny", True).source, "rules")
        with patch.object(settings, "HOST_AI_CALLS_PER_DAY", 1):
            _, call = self.ask(self.ANSWER)
            self.assertEqual(call.call_count, 0)  # The failed call above used today's allowance.
        night_host._calls.clear()
        with patch.object(night_host, "urlopen") as call:
            self.assertEqual(night_host.read_mood("something funny", False).source, "rules")
            with patch.object(settings, "TMDB_API_KEY", "configured"):
                self.assertEqual(night_host.read_mood("something funny", True).source, "rules")
            call.assert_not_called()


class FairnessTests(unittest.TestCase):
    def test_limits_come_before_popularity(self):
        films = [film(id=i, tmdb_popularity=i, provider_metadata={"runtime": f"{90 + 10 * i} min", "original_language": "en"}) for i in range(1, 13)]
        picked = shortlist(films, [set(), set()], [Limits(max_runtime=170), Limits()], "room:0")
        self.assertEqual({m.id for m in picked}, set(range(1, 9)))

    def test_the_least_happy_person_counts(self):
        crowd = film(id=1, genres=["Action"], tmdb_popularity=99)
        shared = film(id=2, genres=["Action", "Romance"], tmdb_popularity=1)
        picked = shortlist([crowd, shared], [{"Action"}, {"Action"}, {"Romance"}], [Limits()] * 3, "room:0")
        self.assertEqual(picked[0].id, 2)

    def test_one_film_per_series_and_new_order_each_round(self):
        films = [film(id=i, enrichment_data={"franchise": "Saga"} if i < 6 else {}) for i in range(1, 40)]
        first = [m.id for m in shortlist(films, [set()], [Limits()], "room:0")]
        self.assertLessEqual(sum(i < 6 for i in first), 1)
        self.assertEqual(first, [m.id for m in shortlist(films, [set()], [Limits()], "room:0")])
        self.assertNotEqual(first, [m.id for m in shortlist(films, [set()], [Limits()], "room:1")])

    def test_unknown_facts_never_meet_a_limit(self):
        fit = member_fit({"Comedy"}, Limits(max_runtime=120, languages=["English"]), film(provider_metadata={}))
        self.assertEqual((fit["score"], len(fit["misses"])), (50, 2))

    def test_scores_match_their_reasons(self):
        self.assertEqual(member_fit({"Comedy", "Crime"}, Limits(), film(genres=["Comedy", "Drama"])), {"score": 50, "matches": ["Comedy"], "misses": []})
        self.assertIsNone(member_fit(set(), Limits(), film())["score"])
        self.assertEqual(fairness({1: 100, 2: 33}), {"level": "tilted", "lowest": 33, "gave_most": 2})
        self.assertEqual(fairness({1: 100, 2: 80})["level"], "even")
        self.assertEqual(fairness({1: 100, 2: None})["level"], "open")
        self.assertIsNone(fairness({1: 100, 2: 0, 3: 0})["gave_most"])


class HostedRoomTests(unittest.TestCase):
    setUp = rooms.MovieNightTests.setUp
    tearDown = rooms.MovieNightTests.tearDown
    register = rooms.MovieNightTests.register
    setup_room = rooms.MovieNightTests.setup_room
    join_start = rooms.MovieNightTests.join_start

    def test_mood_is_read_but_never_saved(self):
        self.setup_room()
        reply = self.alice.post(self.path + "/mood", json={"message": "funny, no horror, under 2 hours"}, headers=self.a)
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual(reply.json()["genres"], ["Comedy"])
        self.assertEqual(self.alice.get(self.path).json()["preferences"], {"genres": [], "favorites": [], "limits": Limits().model_dump()})
        self.assertEqual(self.alice.post(self.path + "/mood", json={"message": "funny"}).status_code, 403)
        self.assertEqual(self.bob.post(self.path + "/mood", json={"message": "funny"}, headers=self.b).status_code, 404)
        self.assertEqual(self.alice.post(self.path + "/mood", json={"message": "x" * 281}, headers=self.a).status_code, 422)

    def test_limits_shape_the_ballot_and_stay_private(self):
        self.setup_room()
        limits = {"avoid": ["Horror"], "max_runtime": 95}
        self.assertEqual(self.alice.put(self.path + "/preferences", json={"genres": ["Comedy"], "limits": limits}, headers=self.a).status_code, 200)
        for bad in ({"avoid": ["Invented"]}, {"max_runtime": 5}, {"year_from": 2000, "year_to": 1990}, {"extra": 1}):
            self.assertEqual(self.alice.put(self.path + "/preferences", json={"limits": bad}, headers=self.a).status_code, 422)
        movies = self.join_start()
        mine = self.alice.get(self.path).json(); theirs = self.bob.get(self.path).json()
        self.assertEqual(mine["movies"][0]["my_fit"]["misses"], ["Length unknown"])
        self.assertIsNone(theirs["movies"][0]["my_fit"]["score"])
        self.assertEqual(theirs["preferences"]["limits"], Limits().model_dump())
        self.assertEqual(theirs["results"], [])  # No fit is shared before the reveal.
        for person, headers, choice in ((self.alice, self.a, "yes"), (self.bob, self.b, "yes")):
            for movie in movies:
                person.put(self.path + "/vote", json={"movie_id": movie["id"], "choice": choice, "round_id": 1}, headers=headers)
        self.assertEqual(self.alice.post(self.path + "/reveal", headers=self.a).status_code, 200)
        text = self.bob.get(self.path).text
        result = self.bob.get(self.path).json()["results"][0]
        self.assertEqual([sorted(row) for row in result["fits"]], [["account_id", "score"]] * 2)
        self.assertNotIn("Horror", text)
        self.assertNotIn("Length unknown", text)

    def test_export_includes_limits(self):
        self.setup_room()
        self.alice.put(self.path + "/preferences", json={"limits": {"avoid": ["War"]}}, headers=self.a)
        night = self.alice.get("/api/auth/export").json()["movie_nights"][0]
        self.assertEqual(night["limits"], {"avoid": ["War"]})

    def test_too_many_readings_are_slowed(self):
        from app.services import redis_store
        redis_store._local_windows.clear(); self.addCleanup(redis_store._local_windows.clear)
        self.setup_room()
        with patch.object(settings, "SINGLE_INSTANCE", True), patch.object(settings, "REDIS_URL", ""), patch("app.api.movie_nights.settings") as api:
            api.is_production = True
            codes = [self.alice.post(self.path + "/mood", json={"message": "funny"}, headers=self.a).status_code for _ in range(13)]
        self.assertEqual(codes, [200] * 12 + [429])
