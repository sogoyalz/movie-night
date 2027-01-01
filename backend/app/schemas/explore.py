from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.movie import MovieSummary


class FilmAddress(BaseModel):
    slug: str
    changed: datetime


class CreditedFilm(MovieSummary):
    jobs: list[str]
    character: str | None = None
    box_office_usd: int | None = None


class Collaborator(BaseModel):
    name: str
    role: str
    film_count: int


class PersonProfile(BaseModel):
    name: str
    roles: list[str]
    film_count: int
    films: list[CreditedFilm]
    genres: list[str]
    collaborators: list[Collaborator]
    box_office_usd: int
    box_office_films: int


class EarningFilm(BaseModel):
    id: int
    slug: str
    title: str
    year: int
    poster_url: str | None = None
    genres: list[str] = []
    box_office_usd: int | None = None
    budget_usd: int | None = None
    multiple: float | None = None


class BoxOfficeCharts(BaseModel):
    film_count: int
    top_earners: list[EarningFilm]
    best_returns: list[EarningFilm]
    biggest_budgets: list[EarningFilm]
    yearly_winners: list[EarningFilm]


class FilmTakings(BaseModel):
    box_office_usd: int | None = None
    budget_usd: int | None = None
    multiple: float | None = None
    rank: int | None = None
    ranked_films: int = 0
    year_rank: int | None = None
    year_films: int = 0


class CollectionLink(BaseModel):
    kind: str
    name: str
    film_count: int


class DirectorCount(BaseModel):
    name: str
    film_count: int


class FilmCollection(BaseModel):
    kind: str
    name: str
    film_count: int
    first_year: int
    last_year: int
    page: int
    total_pages: int
    films: list[MovieSummary]
    related: list[CollectionLink]
    directors: list[DirectorCount]


class ShelfItem(BaseModel):
    name: str
    film_count: int
    backdrop_url: str | None = None


class CollectionShelf(BaseModel):
    kind: str
    total: int
    items: list[ShelfItem]


class ReelFilm(MovieSummary):
    hook: str | None = None


class ReelPage(BaseModel):
    items: list[ReelFilm]
    next_page: int | None = None


class DailyFilm(BaseModel):
    day: date
    number: int
    tries: int
    picture: str
    focus: list[float]
    clues: list[str]
    next_at: datetime


class DailyGuess(BaseModel):
    correct: bool
    title: str
    released: int
    year: Literal["same", "later", "earlier"]
    genres: list[str]
    people: list[str]
