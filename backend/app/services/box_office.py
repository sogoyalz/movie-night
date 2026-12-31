"""Budgets and earnings, compared across the library. Amounts are as recorded on Wikidata."""
from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories.movies import demo_expression

CHART, YEARS = 50, 40
# Tiny budgets, and returns beyond anything a wide release has managed, are recording mistakes far more often than facts.
MIN_BUDGET, MAX_MULTIPLE = 100_000, 300


def _amount(value) -> int | None:
    # Postgres hands JSON numbers back as text, SQLite as numbers.
    text = str(value or "")
    return int(text) if text.isdigit() and int(text) > 0 else None


def return_on_budget(takings: int | None, budget: int | None) -> float | None:
    if not takings or not budget or budget < MIN_BUDGET or takings > budget * MAX_MULTIPLE:
        return None
    return round(takings / budget, 1)


def _earning_films(db: Session) -> list[dict]:
    facts = Movie.provider_metadata
    rows = db.execute(select(Movie.id, Movie.slug, Movie.title, Movie.release_date, Movie.poster_url, Movie.genres,
        facts[("film_facts", "box_office_usd")].as_string().label("takings"), facts[("film_facts", "budget_usd")].as_string().label("budget"))
        .where(~demo_expression(), Movie.release_date <= date.today())).all()
    films = []
    for row in rows:
        takings, budget = _amount(row.takings), _amount(row.budget)
        if takings or budget:
            films.append({"id": row.id, "slug": row.slug, "title": row.title, "year": row.release_date.year, "poster_url": row.poster_url,
                "genres": [genre for genre in row.genres or [] if isinstance(genre, str)][:2], "box_office_usd": takings, "budget_usd": budget,
                "multiple": return_on_budget(takings, budget)})
    return sorted(films, key=lambda film: (-(film["box_office_usd"] or 0), film["id"]))


def box_office_charts(db: Session) -> dict:
    films = _earning_films(db)
    earners = [film for film in films if film["box_office_usd"]]
    winners: dict[int, dict] = {}
    for film in earners:
        winners.setdefault(film["year"], film)
    return {
        "film_count": len(earners), "top_earners": earners[:CHART],
        "best_returns": sorted((film for film in earners if film["multiple"]), key=lambda film: (-film["multiple"], film["id"]))[:CHART],
        "biggest_budgets": sorted((film for film in films if film["budget_usd"]), key=lambda film: (-film["budget_usd"], film["id"]))[:CHART],
        "yearly_winners": [winners[year] for year in sorted(winners, reverse=True)[:YEARS]],
    }


def film_takings(db: Session, movie_id: int) -> dict:
    films = _earning_films(db)
    film = next((film for film in films if film["id"] == movie_id), None)
    if film is None:
        return {}
    result = {key: film[key] for key in ("box_office_usd", "budget_usd", "multiple")}
    if film["box_office_usd"]:
        earners = [other for other in films if other["box_office_usd"]]
        same_year = [other for other in earners if other["year"] == film["year"]]
        result.update(rank=earners.index(film) + 1, ranked_films=len(earners), year_rank=same_year.index(film) + 1, year_films=len(same_year))
    return result
