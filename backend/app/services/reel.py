"""An endless, shuffled run of films, each introduced by one true and surprising fact."""
from __future__ import annotations

import hashlib
from collections import Counter
from datetime import date, timedelta
from math import log1p

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import demo_expression, list_summary_movies_by_ids
from app.services.catalog_enrichment import get_enrichment
from app.services.box_office import return_on_budget
from app.services.film_facts import film_facts
from app.services.provider_metadata import normalize_metadata
from app.services.search_engine import get_index, normalize

PAGE_SIZE = 8
BIG_PRIZES = ("Academy Award for Best Picture", "Palme d'Or", "Golden Lion", "Golden Bear", "Academy Award for Best Director",
              "Academy Award for Best International Feature Film", "Academy Award for Best Animated Feature", "Academy Award for Best Cinematography")


def _chance(seed: int, movie_id: int) -> float:
    return (int.from_bytes(hashlib.sha256(f"{seed}:{movie_id}".encode()).digest()[:6], "big") + 1) / (2 ** 48 + 1)


def _money(amount: int) -> str:
    for size, letter in ((1_000_000_000, "B"), (1_000_000, "M"), (1_000, "K")):
        if amount >= size:
            return f"${amount / size:.1f}".removesuffix(".0") + letter
    return f"${amount}"


def _listed(names: list[str]) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def _sentence(text: str) -> str:
    return text if text.endswith(("?", "!", ".")) else text + "."


def hooks(movie, index) -> dict[str, str]:
    """Every fact worth stopping for, by kind. Only recorded facts, never guesses."""
    facts, metadata, found = film_facts(movie.provider_metadata), normalize_metadata(movie.provider_metadata), {}
    budget, takings = facts["budget_usd"], facts["box_office_usd"]
    multiple = return_on_budget(takings, budget)
    if multiple:
        if multiple >= 8:
            found["money"] = f"Made for {_money(budget)}. Earned {_money(takings)}."
        # A film still in cinemas has not finished earning.
        elif budget >= 20_000_000 and takings < budget and movie.release_date < date.today() - timedelta(days=365):
            found["money"] = f"Cost {_money(budget)}. Took only {_money(takings)} at the box office."
    if takings and takings >= 700_000_000 and "money" not in found:
        found["money"] = f"Earned {_money(takings)} at the box office."
    prize = next((prize for prize in BIG_PRIZES if prize in facts["awards"]), None) or next((award for award in facts["awards"] if award.startswith("Academy Award")), None)
    if prize:
        found["prize"] = f"Winner of the {prize}."
    if len(facts["filming_locations"]) > 1:
        found["place"] = f"Filmed on location: {_listed(facts['filming_locations'][:3])}."
    source = next((name for name in facts["based_on"] if normalize(name) and normalize(name) not in normalize(movie.title)), None)
    if source:
        found["source"] = _sentence(f"Based on {source}")
    score = str(metadata.get("rotten_tomatoes") or "").removesuffix("%")
    if score.isdigit() and int(score) >= 95:
        found["critics"] = f"{score}% on Rotten Tomatoes."
    for director in (get_enrichment(movie).get("directors") or [])[:1]:
        made = index.credits.get(normalize(director), {}).get("by_role", {}).get("Director", set()) - {movie.id} - index.demo
        if len(made) > 1:
            best = sorted(made, key=lambda key: (-index.popularity[key], key))[:2]
            found["director"] = "director:" + ",".join(map(str, best))
    return found


def reel_page(db: Session, seed: int, page: int, genre: str | None = None) -> dict:
    rows = db.execute(select(Movie.id, Movie.genres, Movie.tmdb_popularity).where(
        ~demo_expression(), Movie.backdrop_url.is_not(None), Movie.release_date <= date.today())).all()
    rows = [row for row in rows if not genre or genre in (row.genres or [])]
    # A weighted shuffle: well-known films tend to come early, but anything can turn up.
    order = sorted(rows, key=lambda row: (-_chance(seed, row.id) ** (1 / (0.6 + log1p(max(0.0, row.tmdb_popularity or 0)))), row.id))
    start = (page - 1) * PAGE_SIZE
    ids = [row.id for row in order[start:start + PAGE_SIZE]]
    films = {movie.id: movie for movie in list_summary_movies_by_ids(db, ids)}
    index, used, chosen = get_index(db), Counter(), []
    for movie_id in ids:
        if movie_id not in films:
            continue
        found = hooks(films[movie_id], index)
        # Neighbouring films should not all be introduced the same way.
        kind = min(found, key=lambda kind: (used[kind], _chance(seed, movie_id * 31 + len(kind))), default=None)
        used[kind] += 1
        chosen.append((films[movie_id], found.get(kind)))
    wanted = {int(key) for _, hook in chosen if hook and hook.startswith("director:") for key in hook.removeprefix("director:").split(",")}
    titles = dict(db.execute(select(Movie.id, Movie.title).where(Movie.id.in_(wanted), Movie.release_date <= date.today())).tuples().all()) if wanted else {}

    def wording(hook):
        if not hook or not hook.startswith("director:"):
            return hook
        names = [titles[int(key)] for key in hook.removeprefix("director:").split(",") if int(key) in titles]
        return _sentence(f"From the director of {_listed(names)}") if names else None
    return {"items": [(movie, wording(hook)) for movie, hook in chosen], "next_page": page + 1 if start + PAGE_SIZE < len(order) else None}
