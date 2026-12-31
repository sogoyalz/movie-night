"""Ways into the library built from what is known about each film: genre, series, ratings, takings and awards."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, timedelta
from statistics import median

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import demo_expression, list_summary_movies_by_ids

SHELF_SIZE, MAX_SERIES, NEW_DAYS = 8, 12, 400


def _number(value) -> int:
    digits = str(value or "").removesuffix("%").split("/")[0]
    return int(digits) if digits.isdigit() else 0


def build_discovery(db: Session) -> dict:
    """Read a few columns of every film, then load only the films that are shown."""
    facts = Movie.provider_metadata
    columns = select(
        Movie.id, Movie.genres, Movie.release_date, Movie.tmdb_popularity, Movie.poster_url,
        Movie.enrichment_data["franchise"].as_string().label("series"),
        facts["rotten_tomatoes"].as_string().label("rating"),
        facts[("film_facts", "box_office_usd")].as_string().label("takings"),
        facts[("film_facts", "awards")].as_string().label("awards"),
    )
    rows = db.execute(columns.where(~demo_expression())).all() or db.execute(columns).all()

    genres, series, series_popularity = Counter(), Counter(), defaultdict(float)
    for row in rows:
        genres.update({genre for genre in row.genres or [] if isinstance(genre, str) and genre != "TV Movie"})
        if row.series:
            series[row.series] += 1
            series_popularity[row.series] += row.tmdb_popularity or 0

    today = date.today()
    released = sorted((row for row in rows if row.poster_url and row.release_date <= today), key=lambda row: (-(row.tmdb_popularity or 0), row.id))
    usual = median(row.tmdb_popularity or 0 for row in released) if released else 0
    shelves = {
        "new_and_loved": [row for row in released if row.release_date >= today - timedelta(days=NEW_DAYS) and _number(row.rating) >= 75],
        "award_winners": [row for row in released if (row.awards or "[]") not in ("[]", "null") and _number(row.rating) >= 85],
        "box_office_giants": sorted((row for row in released if _number(row.takings)), key=lambda row: -_number(row.takings)),
        "hidden_gems": sorted((row for row in released if (row.tmdb_popularity or 0) < usual and _number(row.rating) >= 93), key=lambda row: -_number(row.rating)),
    }
    shown: set[int] = set()
    chosen: dict[str, list[int]] = {}
    for name, films in shelves.items():
        chosen[name] = [row.id for row in films if row.id not in shown][:SHELF_SIZE]
        shown.update(chosen[name])

    films = {movie.id: movie for movie in list_summary_movies_by_ids(db, sorted(shown))}
    return {
        "genres": [{"label": label, "movie_count": count} for label, count in sorted(genres.items(), key=lambda item: (-item[1], item[0]))],
        "series": [{"label": label, "movie_count": series[label]} for label in
                   sorted((label for label, count in series.items() if count > 1), key=lambda label: (-series_popularity[label], label))[:MAX_SERIES]],
        "shelves": {name: [films[movie_id] for movie_id in ids if movie_id in films] for name, ids in chosen.items() if ids},
    }
