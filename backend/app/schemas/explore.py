from pydantic import BaseModel

from app.schemas.movie import MovieSummary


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


class ReelFilm(MovieSummary):
    hook: str | None = None


class ReelPage(BaseModel):
    items: list[ReelFilm]
    next_page: int | None = None
