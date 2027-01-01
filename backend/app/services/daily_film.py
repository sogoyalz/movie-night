"""One well-known film a day to guess. Everyone gets the same one, and nothing is stored about who played."""
from __future__ import annotations

import hashlib
from datetime import date, datetime, time, timedelta, timezone
from threading import Lock

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import demo_expression
from app.services.box_office import _amount
from app.services.catalog_enrichment import get_enrichment
from app.services.film_facts import film_facts
from app.services.reel import _listed, _money
from app.services.search_engine import normalize

FIRST_DAY = date(2027, 1, 1)
TRIES = 6
FAMOUS = 150_000_000  # Earnings are the steadiest sign that most people have heard of a film.
REST_DAYS = 90
_chosen: dict[tuple, int] = {}
_lock = Lock()


def today() -> date:
    return datetime.now(timezone.utc).date()


def _rank(day: date, movie_id: int) -> bytes:
    return hashlib.sha256(f"guess:{day.isoformat()}:{movie_id}".encode()).digest()


def film_for(db: Session, day: date) -> Movie | None:
    """The same answer all day: films added since midnight wait until tomorrow."""
    key = (str(db.get_bind().url), day)
    with _lock:
        known = _chosen.get(key)
    if known is not None:
        return db.get(Movie, known)
    rows = db.execute(select(Movie.id, Movie.created_at, Movie.provider_metadata[("film_facts", "box_office_usd")].as_string())
        .where(~demo_expression(), Movie.backdrop_url.is_not(None), Movie.release_date <= day)).all()
    films = [row for row in rows if row[1] is None or row[1].replace(tzinfo=None) < datetime.combine(day, time())] or rows
    pool = [row[0] for row in films if (_amount(row[2]) or 0) >= FAMOUS] or [row[0] for row in films]
    if not pool:
        return None
    recent = {min(pool, key=lambda film: _rank(day - timedelta(days=ago), film)) for ago in range(1, REST_DAYS + 1)} if len(pool) > REST_DAYS * 2 else set()
    chosen = min((film for film in pool if film not in recent), key=lambda film: _rank(day, film))
    with _lock:
        _chosen.clear()
        _chosen[key] = chosen
    return db.get(Movie, chosen)


def _genres(movie: Movie) -> list[str]:
    return [genre for genre in movie.genres or [] if isinstance(genre, str)]


def _ended(sentence: str) -> str:
    """"Robert Downey Jr." already brings its own full stop."""
    return sentence.removesuffix("..") + "." if sentence.endswith("..") else sentence


def clues(movie: Movie) -> list[str]:
    """From vague to generous. A clue that would say the title is left out."""
    facts, people = film_facts(movie.provider_metadata), get_enrichment(movie)
    released = f"It came out in the {movie.release_date.year // 10 * 10}s"
    found = [f"{released}. {_listed(_genres(movie)[:3])}." if _genres(movie) else f"{released}."]
    places = [place for place in facts["set_in"] if place != "Earth"][:2] or facts["filming_locations"][:2]
    if places:
        found.append(f"{'It is set in' if places[0] in facts['set_in'] else 'It was filmed in'} {_listed(places)}.")
    if facts["box_office_usd"]:
        found.append(f"It earned {_money(facts['box_office_usd'])}.")
    if facts["composers"]:
        found.append(f"The music is by {_listed(facts['composers'][:2])}.")
    if people.get("directors"):
        found.append(f"{_listed(people['directors'][:2])} directed it.")
    title = f" {normalize(movie.title)} "
    safe = [_ended(clue) for clue in found if title not in f" {normalize(clue)} "]
    cast = [_ended(f"It stars {_listed(people['cast'][:2])}.")] if people.get("cast") else []
    return [*safe[:TRIES - 1 - len(cast)], *cast]


def puzzle(db: Session, day: date) -> dict | None:
    movie = film_for(db, day)
    if movie is None:
        return None
    spot = _rank(day, 0)
    return {"day": day, "number": (day - FIRST_DAY).days + 1, "tries": TRIES, "picture": movie.backdrop_url, "clues": clues(movie),
        # Where the camera starts, as shares of the picture. It pulls back from here.
        "focus": [round(0.25 + spot[0] / 510, 3), round(0.25 + spot[1] / 510, 3)], "next_at": datetime.combine(day + timedelta(days=1), time(), timezone.utc)}


def judge(db: Session, day: date, guess: Movie) -> dict | None:
    """How close a guess was."""
    movie = film_for(db, day)
    if movie is None:
        return None
    def people(film):
        known = get_enrichment(film)
        return {normalize(name): name for name in [*known.get("directors", []), *known.get("cast", [])]}
    ours, theirs = people(movie), people(guess)
    year = "same" if movie.release_date.year == guess.release_date.year else "later" if movie.release_date > guess.release_date else "earlier"
    return {"correct": movie.id == guess.id, "title": guess.title, "released": guess.release_date.year, "year": year,
        "genres": [genre for genre in _genres(guess) if genre in _genres(movie)], "people": [name for key, name in theirs.items() if key in ours][:2]}
