"""Fair shortlists and the honest reasons behind them.

Everything a person is told about a match comes from these functions, the same
ones that rank the films. Scores use saved tastes and limits, never ballots.
"""
import hashlib
from app.schemas.movie_night import Limits
from app.services.catalog_assistant import movie_languages, movie_runtime

SHORTLIST = 8
EVEN_GAP = 25  # Points between the best and worst served person that still counts as even.
VARIETY_POOL = 40


def limits_of(member) -> Limits:
    return Limits.model_validate(member.limits or {})


def broken_limits(limits: Limits, movie) -> list[str]:
    """Unknown facts never satisfy a limit."""
    broken = [f"{genre} is on your avoid list" for genre in sorted(set(limits.avoid) & set(movie.genres or []))]
    if limits.max_runtime is not None:
        runtime = movie_runtime(movie)
        if runtime is None:
            broken.append("Length unknown")
        elif runtime > limits.max_runtime:
            broken.append(f"{runtime - limits.max_runtime} min over your limit")
    year = movie.release_date.year
    if (limits.year_from and year < limits.year_from) or (limits.year_to and year > limits.year_to):
        broken.append(f"Released in {year}, outside your years")
    if limits.languages and not set(limits.languages) & set(movie_languages(movie)):
        broken.append("Not in a language you picked")
    return broken


def taste_share(wanted: set[str], genres: set[str]) -> float | None:
    """How much of the possible genre overlap a film achieves; None without a taste."""
    if not wanted:
        return None
    return len(wanted & genres) / max(1, min(len(wanted), len(genres)))


def member_fit(wanted: set[str], limits: Limits, movie) -> dict:
    genres = set(movie.genres or [])
    share = taste_share(wanted, genres)
    broken = broken_limits(limits, movie)
    if share is None and not limits.model_dump(exclude_defaults=True):
        return {"score": None, "matches": [], "misses": []}
    # Someone with limits but no favourite genres is satisfied once limits hold.
    score = 100 * (1 if share is None else share) / (2 if broken else 1)
    return {"score": round(score), "matches": sorted(wanted & genres), "misses": broken}


def group_share(shares: list[float | None]) -> float:
    """Average the mean with the least happy person, so nobody is simply outvoted."""
    known = [share for share in shares if share is not None]
    return (min(known) + sum(known) / len(known)) / 2 if known else 0.0


def shortlist(movies, tastes: list[set[str]], limits: list[Limits], seed: str) -> list:
    """Keep everyone's limits first, then fairness. Equal films rotate per round."""
    scored = []
    for movie in movies:
        genres = set(movie.genres or [])
        broken = sum(bool(broken_limits(limit, movie)) for limit in limits)
        scored.append((broken, -group_share([taste_share(taste, genres) for taste in tastes]), -(movie.tmdb_popularity or 0), movie.id, movie))
    scored.sort(key=lambda row: row[:4])
    chosen, series, index = [], set(), 0
    while index < len(scored) and len(chosen) < SHORTLIST:
        tier = [row for row in scored[index:] if row[:2] == scored[index][:2]]
        index += len(tier)
        # Well-known films first, but not the same eight in every room.
        head = sorted(tier[:VARIETY_POOL], key=lambda row: hashlib.sha256(f"{seed}:{row[3]}".encode()).digest())
        for row in head + tier[VARIETY_POOL:]:
            name = (row[4].enrichment_data or {}).get("franchise")
            if len(chosen) == SHORTLIST:
                break
            if name and name in series:
                continue  # One film per series keeps the ballot varied.
            series.add(name)
            chosen.append(row[4])
    return chosen


def fairness(scores: dict[int, int | None]) -> dict:
    """Who a film serves well, and who is giving something up."""
    known = {person: score for person, score in scores.items() if score is not None}
    if len(known) < 2:
        return {"level": "open", "lowest": min(known.values(), default=None), "gave_most": None}
    low, high = min(known.values()), max(known.values())
    lowest = [person for person, score in known.items() if score == low]
    even = high - low < EVEN_GAP
    return {"level": "even" if even else "tilted", "lowest": low, "gave_most": lowest[0] if not even and len(lowest) == 1 else None}
