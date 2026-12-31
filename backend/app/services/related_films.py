"""Films connected to one another by stored credits, series and genre."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import list_summary_movies_by_ids
from app.services.search_engine import WEIGHTS, get_index, normalize


def related_films(db: Session, movie: Movie, enrichment: dict, limit: int = 8) -> list[tuple[Movie, str]]:
    """Return films with the plain reason each one is connected."""
    index = get_index(db)
    scores: dict[int, float] = {}
    reasons: dict[int, tuple[float, str]] = {}

    def connect(movie_ids, weight, reason):
        for movie_id in movie_ids:
            scores[movie_id] = scores.get(movie_id, 0.0) + weight
            if weight > reasons.get(movie_id, (0.0, ""))[0]:
                reasons[movie_id] = (weight, reason)

    if enrichment.get("franchise"):
        words = normalize(enrichment["franchise"]).split()
        found = [{key for key, weight in index.postings.get(word, {}).items() if weight >= WEIGHTS["series"]} for word in words]
        if found:
            connect(set.intersection(*found), 12.0, f"Also {enrichment['franchise']}")
    for key, role, weight, wording in (("directors", "Director", 6.0, "Directed by {}"), ("cast", "Cast", 3.5, "With {}"), ("writers", "Writer", 2.5, "Written by {}")):
        for person in enrichment.get(key, [])[:8]:
            credit = index.credits.get(normalize(person))
            if credit:
                connect(credit["by_role"].get(role, ()), weight, wording.format(person))
    genres = [genre for genre in movie.genres or [] if isinstance(genre, str)]
    for genre in genres:
        words = [index.postings.get(word, {}) for word in normalize(genre).split()]
        if words:
            shared = {key for key in set.intersection(*(set(word) for word in words)) if all(word[key] >= WEIGHTS["genre"] for word in words)}
            connect(shared, 1.6 / max(1, len(genres)) ** .5, f"More {genre.lower()}")
    scores.pop(movie.id, None)
    for demo in index.demo:
        scores.pop(demo, None)
    ranked = sorted(scores, key=lambda key: (-(scores[key] + min(index.popularity[key], 200) / 200), key))[:limit]
    films = {item.id: item for item in list_summary_movies_by_ids(db, ranked)}
    return [(films[key], reasons[key][1]) for key in ranked if key in films]
