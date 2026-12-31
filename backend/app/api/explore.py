"""Pages made for wandering: people, collections, box office and the Reel."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.explore import BoxOfficeCharts, CollectionShelf, CreditedFilm, FilmCollection, FilmTakings, PersonProfile, ReelFilm, ReelPage
from app.services.box_office import box_office_charts, film_takings
from app.services.collections import collection, collection_index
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
