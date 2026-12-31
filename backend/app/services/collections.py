"""Films gathered by one recorded detail: a theme, a place, a prize, a language."""
from __future__ import annotations

from collections import Counter, defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import demo_expression, list_summary_movies_by_ids
from app.services.search_engine import normalize

KINDS = {"theme": "subjects", "filmed-in": "filming_locations", "set-in": "set_in", "award": "awards",
         "based-on": "based_on", "country": "countries", "language": "languages"}
ORDERS = {"popular": lambda row: (-(row.tmdb_popularity or 0), row.id), "newest": lambda row: (-row.release_date.toordinal(), row.id),
          "oldest": lambda row: (row.release_date, row.id)}
PAGE_SIZE, SHELF, MIN_FILMS, NEIGHBOURS = 48, 12, 3, 8


def _listed(kind: str):
    # Only the list itself: a film's stored facts also hold its whole plot.
    return Movie.provider_metadata[("film_facts", KINDS[kind])].as_json().label(KINDS[kind])


def _rows(db: Session, *kinds: str):
    return db.execute(select(Movie.id, Movie.release_date, Movie.tmdb_popularity, Movie.backdrop_url,
        *(_listed(kind) for kind in kinds)).where(~demo_expression())).all()


def _names(row, kind: str) -> list[str]:
    values = getattr(row, KINDS[kind])
    return [name for name in values if isinstance(name, str) and name.strip()] if isinstance(values, list) else []


def collection(db: Session, kind: str, name: str, page: int = 1, order: str = "popular") -> dict | None:
    key, spellings, chosen = normalize(name), Counter(), []
    for row in _rows(db, kind):
        matches = [value for value in _names(row, kind) if normalize(value) == key] if key else []
        if matches:
            chosen.append(row)
            spellings.update(matches[:1])
    if not chosen:
        return None
    chosen.sort(key=ORDERS[order])
    pages = max(1, -(-len(chosen) // PAGE_SIZE))
    page = min(page, pages)
    ids = [row.id for row in chosen]
    shown = ids[(page - 1) * PAGE_SIZE:page * PAGE_SIZE]
    films = {movie.id: movie for movie in list_summary_movies_by_ids(db, shown)}
    years = [row.release_date.year for row in chosen]
    return {"kind": kind, "name": spellings.most_common(1)[0][0], "film_count": len(ids), "first_year": min(years), "last_year": max(years),
            "page": page, "total_pages": pages, "films": [films[movie_id] for movie_id in shown if movie_id in films], **_neighbours(db, ids, kind, key)}


def _neighbours(db: Session, ids: list[int], kind: str, key: str) -> dict:
    """What else these films share, so every collection leads to another."""
    related, directors = Counter(), Counter()
    # Countries and languages are shared by nearly everything, so they say little.
    others = ("theme", "set-in", "filmed-in", "award")
    rows = db.execute(select(*(_listed(other) for other in others), Movie.enrichment_data["directors"].as_json().label("directors")).where(Movie.id.in_(ids)))
    for row in rows:
        for other in others:
            related.update({(other, value) for value in _names(row, other) if (other, normalize(value)) != (kind, key)})
        directors.update({name for name in row.directors if isinstance(name, str)} if isinstance(row.directors, list) else ())
    by_kind: dict[str, int] = defaultdict(int)
    chosen = []
    for (other, value), count in sorted(related.items(), key=lambda item: (-item[1], item[0])):
        if count > 1 and by_kind[other] < 3 and len(chosen) < NEIGHBOURS:
            by_kind[other] += 1
            chosen.append({"kind": other, "name": value, "film_count": count})
    return {"related": chosen, "directors": [{"name": name, "film_count": count} for name, count in
        sorted(directors.items(), key=lambda item: (-item[1], item[0]))[:6] if count > 1]}


def collection_index(db: Session) -> list[dict]:
    """The fullest collections of each kind, each with a still no other one uses."""
    rows, used, shelves = sorted(_rows(db, *KINDS), key=ORDERS["popular"]), set(), []
    for kind in KINDS:
        members = defaultdict(list)
        for row in rows:
            for value in dict.fromkeys(_names(row, kind)):
                members[value].append(row)
        full = sorted(((value, films) for value, films in members.items() if len(films) >= MIN_FILMS), key=lambda item: (-len(item[1]), item[0]))
        items = []
        for value, films in full[:SHELF]:
            still = next((film for film in films if film.backdrop_url and film.id not in used), None)
            if still:
                used.add(still.id)
            items.append({"name": value, "film_count": len(films), "backdrop_url": still.backdrop_url if still else None})
        if items:
            shelves.append({"kind": kind, "total": len(full), "items": items})
    return shelves
