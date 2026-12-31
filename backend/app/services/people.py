"""What one person did across the library, from stored credits."""
from __future__ import annotations

from collections import Counter

from sqlalchemy.orm import Session

from app.repositories.movies import list_summary_movies_by_ids
from app.services.catalog_enrichment import get_enrichment
from app.services.film_facts import film_facts
from app.services.search_engine import get_index, normalize

JOBS = (("Director", "directors"), ("Writer", "writers"), ("Producer", "producers"), ("Composer", "composers"),
        ("Cinematographer", "cinematographers"), ("Editor", "editors"))
MAX_COLLABORATORS = 8


def _credits(movie) -> dict[str, dict[str, str]]:
    """Every credited person by role, keyed by normalised name so spellings meet."""
    enrichment, facts = get_enrichment(movie), film_facts(movie.provider_metadata)
    result = {role: {normalize(name): name for name in [*(enrichment.get(key) or []), *facts.get(key, [])]} for role, key in JOBS}
    result["Cast"] = {normalize(name): name for name in [*(enrichment.get("cast") or []), *(row["name"] for row in facts["cast_roles"])]}
    return result


def person_profile(db: Session, name: str) -> dict | None:
    index = get_index(db)
    key = normalize(name)
    credit = index.credits.get(key)
    if not credit:
        return None
    ids = [movie_id for movie_id in credit["films"] if movie_id not in index.demo] or list(credit["films"])
    movies = sorted(list_summary_movies_by_ids(db, ids), key=lambda movie: (movie.release_date, movie.id), reverse=True)

    films, genres, partners, roles = [], Counter(), {}, Counter()
    takings = []
    for movie in movies:
        people, facts = _credits(movie), film_facts(movie.provider_metadata)
        jobs = [role for role, names in people.items() if key in names]
        if not jobs:
            continue  # the index is refreshed in the background and can be a moment behind
        roles.update(jobs)
        character = next((row["character"] for row in facts["cast_roles"] if normalize(row["name"]) == key), None)
        films.append((movie, {"jobs": jobs, "character": character, "box_office_usd": facts["box_office_usd"]}))
        if facts["box_office_usd"]:
            takings.append(facts["box_office_usd"])
        genres.update(genre for genre in movie.genres or [] if isinstance(genre, str))
        for role in ("Director", "Cast", "Composer", "Cinematographer", "Writer"):
            for other, spelled in people[role].items():
                if other != key:
                    partner = partners.setdefault(other, {"name": spelled, "roles": Counter(), "films": set()})
                    partner["roles"][role] += 1
                    partner["films"].add(movie.id)
    if not films:
        return None
    closest = sorted((partner for partner in partners.values() if len(partner["films"]) > 1), key=lambda partner: (-len(partner["films"]), partner["name"]))
    return {
        "name": credit["name"], "roles": [role for role, _ in roles.most_common()], "film_count": len(films), "films": films,
        "genres": [genre for genre, _ in genres.most_common(3)],
        "collaborators": [{"name": partner["name"], "role": "Director" if "Director" in partner["roles"] else partner["roles"].most_common(1)[0][0], "film_count": len(partner["films"])} for partner in closest[:MAX_COLLABORATORS]],
        "box_office_usd": sum(takings), "box_office_films": len(takings),
    }
