"""Pages made for wandering: people, collections, box office and the Reel."""
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy import func, not_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.movie import Movie
from app.repositories.movies import demo_expression
from app.schemas.movie import MovieSummary
from app.schemas.explore import BoxOfficeCharts, CollectionShelf, CreditedFilm, DailyFilm, DailyGuess, FilmAddress, FilmCollection, FilmTakings, PersonProfile, ReelFilm, ReelPage
from app.services.box_office import box_office_charts, film_takings
from app.services.collections import collection, collection_index
from app.services.daily_film import film_for, judge, puzzle, today
from app.services.movie_serialization import serialize_summary
from app.services.people import person_profile
from app.services.reel import reel_page

router = APIRouter()


@router.get("/film-addresses", response_model=list[FilmAddress])
def read_film_addresses(db: Session = Depends(get_db)):
    """Every film's address, for the sitemap."""
    rows = db.execute(select(Movie.slug, func.coalesce(Movie.updated_at, Movie.created_at)).where(not_(demo_expression())).order_by(Movie.tmdb_popularity.desc(), Movie.id).limit(50_000))
    return [FilmAddress(slug=slug, changed=changed) for slug, changed in rows]


@router.get("/people", response_model=PersonProfile)
def read_person(name: str = Query(..., min_length=1, max_length=200), db: Session = Depends(get_db)):
    profile = person_profile(db, name)
    if profile is None:
        raise HTTPException(status_code=404, detail="No films with this person in the library")
    return PersonProfile(**{**profile, "films": [CreditedFilm(**serialize_summary(movie).model_dump(), **credit) for movie, credit in profile["films"]]})


@router.get("/collections", response_model=list[CollectionShelf])
def read_collections(db: Session = Depends(get_db)):
    return collection_index(db)


@router.get("/collections/{kind}", response_model=FilmCollection)
def read_collection(kind: Literal["theme", "filmed-in", "set-in", "award", "based-on", "country", "language"], name: str = Query(..., min_length=1, max_length=200),
                    page: int = Query(default=1, ge=1, le=1000), sort: Literal["popular", "newest", "oldest"] = "popular", db: Session = Depends(get_db)):
    found = collection(db, kind, name, page, sort)
    if found is None:
        raise HTTPException(status_code=404, detail="No films in the library share this")
    return FilmCollection(**{**found, "films": [serialize_summary(movie) for movie in found["films"]]})


@router.get("/box-office", response_model=BoxOfficeCharts)
def read_box_office(db: Session = Depends(get_db)):
    return box_office_charts(db)


@router.get("/box-office/film/{movie_id}", response_model=FilmTakings)
def read_film_takings(movie_id: Annotated[int, Path(ge=1, le=2147483647)], db: Session = Depends(get_db)):
    return film_takings(db, movie_id)


@router.get("/reel", response_model=ReelPage)
def read_reel(seed: int = Query(default=0, ge=0, le=99), page: int = Query(default=1, ge=1, le=2000), genre: str | None = Query(default=None, max_length=40), db: Session = Depends(get_db)):
    found = reel_page(db, seed, page, genre)
    return ReelPage(items=[ReelFilm(**serialize_summary(movie).model_dump(), hook=hook) for movie, hook in found["items"]], next_page=found["next_page"])


def playable_day(day: date | None = Query(default=None)) -> date:
    """Today, or yesterday for someone who was still playing at midnight. Later days stay secret."""
    now = today()
    if day is not None and day not in (now, now - timedelta(days=1)):
        raise HTTPException(status_code=404, detail="That day’s film is not open")
    return day or now


@router.get("/daily-film", response_model=DailyFilm)
def read_daily_film(day: date = Depends(playable_day), db: Session = Depends(get_db)):
    found = puzzle(db, day)
    if found is None:
        raise HTTPException(status_code=404, detail="There is no film to guess yet")
    return found


@router.get("/daily-film/guess", response_model=DailyGuess)
def read_daily_guess(movie_id: Annotated[int, Query(ge=1, le=2147483647)], day: date = Depends(playable_day), db: Session = Depends(get_db)):
    guess = db.get(Movie, movie_id)
    found = judge(db, day, guess) if guess else None
    if found is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    return found


@router.get("/daily-film/answer", response_model=MovieSummary)
def read_daily_answer(day: date = Depends(playable_day), db: Session = Depends(get_db)):
    movie = film_for(db, day)
    if movie is None:
        raise HTTPException(status_code=404, detail="There is no film to guess yet")
    return serialize_summary(movie)
