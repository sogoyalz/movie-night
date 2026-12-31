"""Pages made for wandering: people, box office and the Reel."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.explore import BoxOfficeCharts, CreditedFilm, FilmTakings, PersonProfile, ReelFilm, ReelPage
from app.services.box_office import box_office_charts, film_takings
from app.services.movie_serialization import serialize_summary
from app.services.people import person_profile
from app.services.reel import reel_page

router = APIRouter()


@router.get("/people", response_model=PersonProfile)
def read_person(name: str = Query(..., min_length=1, max_length=200), db: Session = Depends(get_db)):
    profile = person_profile(db, name)
    if profile is None:
        raise HTTPException(status_code=404, detail="No films with this person in the library")
    return PersonProfile(**{**profile, "films": [CreditedFilm(**serialize_summary(movie).model_dump(), **credit) for movie, credit in profile["films"]]})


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
