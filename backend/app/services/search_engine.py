"""Ranked catalog search with typo tolerance and natural phrases.

The index is a small in-process structure built from stored catalog rows. When the
catalog changes, a new one is built in the background while the old one keeps
answering. Every word in a query must match somewhere:
title, people, characters, series, studio, genre, year, language or story. Words
are never turned into hard filters, so "1917" finds both the film called 1917
and films from that year, with the title first.
"""
from __future__ import annotations

import logging
import math
import re
import unicodedata
from bisect import bisect_left
from collections import defaultdict
from dataclasses import dataclass, field
from threading import Lock, Thread
from time import monotonic
from weakref import WeakKeyDictionary

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import catalog_version, is_demo_row
from app.services.catalog_enrichment import CATALOG_ENRICHMENTS
from app.services.film_facts import film_facts

logger = logging.getLogger(__name__)

MAX_QUERY_LENGTH, MAX_WORDS, RECHECK_SECONDS = 200, 12, 5
REST_FACTOR = 20  # after a rebuild, wait this many times its duration before the next one
WEIGHTS = {"title": 10.0, "people": 7.0, "series": 7.0, "genre": 6.0, "character": 5.0, "studio": 4.0,
           "year": 5.0, "place": 3.0, "subject": 3.0, "story": 1.4}
_BY_WEIGHT = sorted(WEIGHTS.items(), key=lambda item: -item[1])
STOPWORDS = frozenset("a an and the of in on at to for with by from about is film films movie movies starring directed featuring set like best good some".split())
# Everyday words for the catalog's own genre names.
GENRE_WORDS = {
    "scifi": "Science Fiction", "sci-fi": "Science Fiction", "funny": "Comedy", "comedies": "Comedy", "humor": "Comedy",
    "scary": "Horror", "spooky": "Horror", "romantic": "Romance", "love": "Romance", "animated": "Animation", "anime": "Animation",
    "cartoon": "Animation", "cartoons": "Animation", "kids": "Family", "thrillers": "Thriller", "suspense": "Thriller", "dramas": "Drama",
    "westerns": "Western", "documentaries": "Documentary", "musical": "Music", "musicals": "Music", "historical": "History",
    "heist": "Crime", "gangster": "Crime", "mysteries": "Mystery", "whodunit": "Mystery", "magical": "Fantasy", "superhero": "Action",
}
# These only hint at a genre, so the genre is used when few films contain the word itself.
LOOSE_GENRE_WORDS = frozenset({"heist", "gangster", "superhero"})
_JOINED = ((re.compile(r"\bsci[\s-]?fi\b"), "scifi"), (re.compile(r"\brom[\s-]?com\b"), "romantic funny"))


_SEPARATORS = re.compile(r"[\W_]+")


def normalize(text: str) -> str:
    """Case, accent and punctuation insensitive text: Amélie -> amelie."""
    if text.isascii():
        plain = text.lower()
    else:
        plain = unicodedata.normalize("NFKD", text.casefold().replace("ß", "ss").replace("ø", "o").replace("ł", "l"))
        for mark in {char for char in set(plain) if unicodedata.combining(char)}:
            plain = plain.replace(mark, "")
        plain = plain.casefold().replace("’", "")
    return " ".join(_SEPARATORS.sub(" ", plain.replace("'", "")).split())


@dataclass
class SearchHit:
    movie_id: int
    score: float


@dataclass
class SearchOutcome:
    hits: list[SearchHit] = field(default_factory=list)
    corrected_query: str | None = None
    people: list[dict] = field(default_factory=list)
    partial: bool = False


class SearchIndex:
    def __init__(self, rows):
        self.postings: dict[str, dict[int, float]] = defaultdict(dict)
        self.titles, self.popularity = {}, {}
        self.demo: set[int] = set()  # illustrative entries, listed after sourced films
        self.credits: dict[str, dict] = {}
        self.names: set[str] = set()  # words worth correcting a typo towards
        frequency: dict[str, int] = defaultdict(int)
        for row in rows:
            self._add(row, frequency)
        # Every name on its own line, each word after a space, so one text scan finds words by their start.
        self.name_lines = "".join(f"\n {name}" for name in self.credits) + "\n"
        self.size = max(1, len(self.titles))
        self.words = sorted(self.postings)
        self.frequency = frequency
        self.by_shape: dict[int, list[str]] = defaultdict(list)
        for word in self.names:
            self.by_shape[len(word)].append(word)

    def _add(self, row, frequency):
        demo = {} if (row.tmdb_id or 0) > 0 else CATALOG_ENRICHMENTS.get(row.slug, {})
        stored = row.enrichment_data if isinstance(row.enrichment_data, dict) and row.enrichment_data else demo
        facts = film_facts(row.provider_metadata)

        def names(key):
            value = stored.get(key)
            return [item for item in value if isinstance(item, str) and item != "TBD"] if isinstance(value, list) else []

        cast, directors, writers = names("cast"), names("directors"), names("writers")
        # The stored cast is the billed few; the sourced roles name the rest.
        credited = (("Director", directors), ("Cast", cast + [role["name"] for role in facts["cast_roles"]]), ("Writer", writers),
                    ("Producer", facts["producers"]), ("Composer", facts["composers"]), ("Cinematographer", facts["cinematographers"]), ("Editor", facts["editors"]))
        year = str(row.release_date.year)
        decade = f"{year[:3]}0s"
        fields = {
            "title": [row.title], "people": [person for _, people in credited for person in people],
            "series": [stored.get("franchise") if isinstance(stored.get("franchise"), str) else ""],
            "genre": [g for g in (row.genres or []) if isinstance(g, str)], "studio": names("studios"), "year": [year, decade, decade[2:]],
            "character": [role["character"] for role in facts["cast_roles"] if role["character"]],
            "place": facts["set_in"] + facts["countries"] + facts["languages"], "subject": facts["subjects"] + facts["based_on"] + facts["awards"],
            "story": [row.overview or "", facts["summary"] or "", facts["plot"] or ""],
        }
        if "Science Fiction" in fields["genre"]:
            fields["genre"].append("scifi")
        self.titles[row.id] = normalize(row.title)
        self.popularity[row.id] = max(0.0, row.tmdb_popularity or 0.0)
        if is_demo_row(row.tmdb_id, row.provider_metadata):
            self.demo.add(row.id)
        seen = set()
        for name, weight in _BY_WEIGHT:  # heaviest first, so a word's first field is its best
            values = fields[name]
            words = set(normalize(" ".join(values)).split())
            if name in {"title", "series", "character"}:
                words |= {joined for value in values for joined in _joined_pairs(value)}
            if name in {"title", "people", "series", "character"}:
                self.names.update(word for word in words if len(word) > 3 and not word.isdigit())
            for word in words - seen:
                self.postings[word][row.id] = weight
                frequency[word] += 1
            seen |= words
        for role, people in credited:
            for person in dict.fromkeys(people):
                credit = self.credits.setdefault(normalize(person), {"name": person, "roles": [], "films": set(), "by_role": {}})
                credit["films"].add(row.id)
                credit["by_role"].setdefault(role, set()).add(row.id)
                if role not in credit["roles"]:
                    credit["roles"].append(role)

    def _prefix(self, prefix, limit=400):
        start = bisect_left(self.words, prefix)
        for word in self.words[start:start + limit]:
            if not word.startswith(prefix):
                return
            yield word

    def _rarity(self, word):
        return 0.55 + 0.45 * math.log1p(self.size / max(1, self.frequency.get(word, 1))) / math.log1p(self.size)

    def _matches(self, word, complete=True):
        """Films matching one query word: exact, then word starts, then its genre meaning.

        ``complete`` is off for finished words, so "space heist" does not match Kevin Spacey.
        """
        scores: dict[int, float] = {}

        def add(term, factor):
            rarity = self._rarity(term) * factor
            for movie_id, weight in self.postings.get(term, {}).items():
                scores[movie_id] = max(scores.get(movie_id, 0.0), weight * rarity)

        add(word, 1.0)
        # "ghosts" should also find "ghost" and the reverse.
        for variant in ({word[:-1], word[:-2] if word.endswith("es") else ""} if word.endswith("s") else {word + "s"}):
            if len(variant) > 2:
                add(variant, 0.9)
        if (complete or word not in self.postings) and len(word) > 1 and not word.isdigit():
            for term in self._prefix(word):
                if term != word:
                    add(term, 0.75 * len(word) / len(term) + 0.1)
        if word in GENRE_WORDS and not (word in LOOSE_GENRE_WORDS and len(scores) >= 5):
            concept = normalize(GENRE_WORDS[word]).split()
            sets = [self.postings.get(term, {}) for term in concept]
            for movie_id in set.intersection(*(set(items) for items in sets)) if sets else ():
                if all(items[movie_id] >= WEIGHTS["genre"] for items in sets):
                    scores[movie_id] = max(scores.get(movie_id, 0.0), WEIGHTS["genre"])
        return scores

    def _correct(self, word, phrase):
        """The closest title or person word, preferring one that completes a known title or name."""
        if len(word) < 4 or word.isdigit():
            return None
        allowed = 1 if len(word) < 7 else 2
        close = []
        for length in range(len(word) - allowed, len(word) + allowed + 1):
            for candidate in self.by_shape.get(length, ()):
                distance = _edits(word, candidate, allowed)
                if distance <= allowed:
                    close.append((distance, candidate[0] != word[0], -self.frequency.get(candidate, 0), candidate))
        close.sort()
        if " " in phrase:
            for *_, candidate in close[:12]:
                corrected = re.sub(rf"\b{re.escape(word)}\b", candidate, phrase)
                if corrected in self.credits or any(corrected in title for title in self.titles.values()):
                    return candidate
        return close[0][-1] if close else None

    def search(self, query: str) -> SearchOutcome:
        text = query[:MAX_QUERY_LENGTH].casefold()
        for pattern, replacement in _JOINED:
            text = pattern.sub(replacement, text)
        phrase = normalize(text)
        words = list(dict.fromkeys(phrase.split()))[:MAX_WORDS]
        meaningful = [word for word in words if word not in STOPWORDS] or words
        if not meaningful:
            return SearchOutcome()

        corrections, matches = {}, []
        for word in meaningful:
            found = self._matches(word, complete=word == words[-1])
            if not found:
                corrected = self._correct(word, phrase)
                if corrected:
                    corrections[word] = corrected
                    found = {movie_id: score * 0.8 for movie_id, score in self._matches(corrected).items()}
            matches.append(found)
        phrase = " ".join(corrections.get(word, word) for word in phrase.split())

        required = set.intersection(*(set(found) for found in matches))
        partial = False
        # Longer descriptions may contain a word the catalog has never seen.
        if not required and len(meaningful) > 2:
            counts = defaultdict(int)
            for found in matches:
                for movie_id in found:
                    counts[movie_id] += 1
            needed = max(2, math.ceil(len(meaningful) * 0.6))
            required = {movie_id for movie_id, count in counts.items() if count >= needed}
            partial = bool(required)

        sourced_titles = {self.titles[movie_id] for movie_id in required if movie_id not in self.demo}
        hits = []
        for movie_id in required:
            if movie_id in self.demo and self.titles[movie_id] in sourced_titles:
                continue  # the real film is already in these results
            score = sum(found.get(movie_id, 0.0) for found in matches)
            title = self.titles[movie_id]
            if title.replace(" ", "") == phrase.replace(" ", ""):
                score += 60
            elif title.startswith(phrase + " ") or title.removeprefix("the ") == phrase:
                score += 28
            elif f" {phrase} " in f" {title} ":
                score += 16
            elif title.startswith(phrase):
                score += 14
            if movie_id in self.demo:
                score -= 12
            score += 1.1 * math.log1p(self.popularity[movie_id])
            hits.append(SearchHit(movie_id, round(score, 4)))
        hits.sort(key=lambda hit: (-hit.score, self.titles[hit.movie_id], hit.movie_id))
        return SearchOutcome(hits, phrase if corrections and hits else None, self._people(phrase), partial)

    def _names_with(self, words):
        """Names in which every given word starts some word of the name."""
        lines, starts = self.name_lines, sorted((f" {word}" for word in words), key=len, reverse=True)
        at = lines.find(starts[0])
        while at >= 0:
            end = lines.index("\n", at)
            line = lines[lines.rindex("\n", 0, at) + 1:end]
            if all(start in line for start in starts):
                yield line[1:]
            at = lines.find(starts[0], end)

    def _people(self, phrase, limit=4):
        words = [word for word in phrase.split() if word not in STOPWORDS]
        if not words or len(" ".join(words)) < 3:
            return []
        found = []
        for name in self._names_with(words):
            credit, parts = self.credits[name], name.split()
            exact = name == " ".join(words)
            found.append(((not exact, not all(word in parts for word in words), -len(credit["films"]), name), credit))
        return [{"name": credit["name"], "roles": credit["roles"], "film_count": len(credit["films"])}
                for _, credit in sorted(found, key=lambda item: item[0])[:limit]]


def _joined_pairs(text: str) -> set[str]:
    """People type "spiderman" and "starwars"; index neighbouring words as one too."""
    words = normalize(text).split()
    return {a + b for a, b in zip(words, words[1:]) if a not in STOPWORDS and b not in STOPWORDS and len(a) > 2 and len(b) > 2}


def _edits(left: str, right: str, limit: int) -> int:
    """Edit distance counting swapped neighbours as one mistake; stops past the limit."""
    before, previous = None, list(range(len(right) + 1))
    for i, a in enumerate(left, 1):
        current = [i]
        for j, b in enumerate(right, 1):
            cost = min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a != b))
            if before and j > 1 and a == right[j - 2] and left[i - 2] == b:
                cost = min(cost, before[j - 2] + 1)
            current.append(cost)
        if min(current) > limit:
            return limit + 1
        before, previous = previous, current
    return previous[-1]


@dataclass
class _Cached:
    index: SearchIndex
    version: tuple
    checked: float
    rebuild_after: float
    rebuilding: bool = False


_INDEXES: WeakKeyDictionary = WeakKeyDictionary()
_LOCK = Lock()


def _build(db: Session, version: tuple) -> _Cached:
    started = monotonic()
    index = SearchIndex(db.execute(select(Movie.id, Movie.tmdb_id, Movie.slug, Movie.title, Movie.overview, Movie.genres,
        Movie.release_date, Movie.tmdb_popularity, Movie.enrichment_data, Movie.provider_metadata)))
    now = monotonic()
    logger.info("Search index built: %d films in %.1fs", len(index.titles), now - started)
    return _Cached(index, version, now, now + (now - started) * REST_FACTOR)


def _rebuild(engine, version: tuple) -> None:
    try:
        with Session(engine) as db:
            fresh = _build(db, version)
        with _LOCK:
            _INDEXES[engine] = fresh
    except Exception:
        logger.exception("Search index rebuild failed; keeping the previous one")
        with _LOCK:
            cached = _INDEXES[engine]
            cached.rebuilding, cached.rebuild_after = False, monotonic() + 60


def get_index(db: Session) -> SearchIndex:
    """The current index. Only the very first request waits for a build; later changes are picked up in the background."""
    engine = db.get_bind()
    engine = getattr(engine, "engine", engine)
    cached = _INDEXES.get(engine)
    if cached is None:
        with _LOCK:
            cached = _INDEXES.get(engine)
            if cached is None:
                cached = _INDEXES[engine] = _build(db, catalog_version(db))
        return cached.index
    now = monotonic()
    if cached.rebuilding or now < cached.rebuild_after or now - cached.checked < RECHECK_SECONDS:
        return cached.index
    version = catalog_version(db)
    with _LOCK:
        cached.checked = now
        start = version != cached.version and not cached.rebuilding and _INDEXES.get(engine) is cached
        cached.rebuilding = cached.rebuilding or start
    if start:
        Thread(target=_rebuild, args=(engine, version), daemon=True, name="search-index").start()
    return cached.index


def warm_index(engine) -> None:
    """Build the index ahead of the first visitor."""
    try:
        with Session(engine) as db:
            get_index(db)
    except Exception:
        logger.exception("Search index could not be prepared at startup")


def search_catalog(db: Session, query: str) -> SearchOutcome:
    return get_index(db).search(query)
