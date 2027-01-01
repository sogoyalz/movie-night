from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.schemas.discovery import (
    AutocompleteSuggestion,
    DiscoveryDashboardResponse,
)
from app.schemas.movie import CatalogFacets, InstantSearchResponse, SearchResponse
from app.db.session import get_db
from app.services.movie_data import derive_canonical_status
from app.repositories import movies as movie_repository
from app.services.catalog_browser import CatalogBrowseFilters, browse_catalog
from app.services.discovery import build_discovery
from app.services.search_engine import search_catalog
from app.services.movie_serialization import serialize_summary as _serialize_summary_fast

router = APIRouter()


@router.get("", response_model=SearchResponse)
def search_movies(
    q: str = Query(..., min_length=1, max_length=200),
    status: str | None = Query(default=None),
    genre: str | None = Query(default=None),
    franchise: str | None = Query(default=None),
    studio: str | None = Query(default=None),
    director: str | None = Query(default=None),
    year: int | None = Query(default=None),
    min_rating: float | None = Query(default=None, ge=0, le=10),
    min_hype: float | None = Query(default=None, ge=0, le=100),
    min_popularity: float | None = Query(default=None, ge=0),
    sort: str = Query(default="relevance"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=48),
    facets: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    """Ranked search over titles, people, characters, series, genres, years and story."""
    outcome = search_catalog(db, q)
    result = browse_catalog(
        db,
        CatalogBrowseFilters(
            ranked_ids=[hit.movie_id for hit in outcome.hits],
            status=status if status and status != "all" else None,
            genre=genre if genre and genre != "all" else None,
            franchise=franchise if franchise and franchise != "all" else None,
            studio=studio if studio and studio != "all" else None,
            director=director if director and director != "all" else None,
            year=year,
            min_rating=min_rating,
            min_hype=min_hype,
            min_popularity=min_popularity,
            sort=sort,
            page=page,
            page_size=page_size,
            facets=facets,
        ),
    )
    return SearchResponse(
        corrected_query=outcome.corrected_query,
        partial=outcome.partial,
        people=outcome.people,
        items=[_serialize_summary_fast(movie) for movie in result.movies],
        total=result.total,
        page=result.page,
        page_size=result.page_size,
        total_pages=result.total_pages,
        facets=CatalogFacets(**result.facets),
    )


@router.get("/instant", response_model=InstantSearchResponse)
def instant_search(q: str = Query(..., min_length=1, max_length=200), limit: int = Query(default=6, ge=1, le=10), db: Session = Depends(get_db)):
    """As-you-type results: the best few films and people, without filters."""
    outcome = search_catalog(db, q)
    order = [hit.movie_id for hit in outcome.hits[:limit]]
    films = {movie.id: movie for movie in movie_repository.list_summary_movies_by_ids(db, order)}
    return InstantSearchResponse(
        items=[_serialize_summary_fast(films[movie_id]) for movie_id in order if movie_id in films],
        total=len(outcome.hits), corrected_query=outcome.corrected_query, people=outcome.people,
    )


@router.get("/suggest", response_model=list[AutocompleteSuggestion])
def suggest_movies(q: str = Query(..., min_length=1), limit: int = Query(default=6, ge=1, le=10), db: Session = Depends(get_db)):
    query = q.strip().lower()
    matches = movie_repository.search_movies(db, query, limit=limit)
    return [
        AutocompleteSuggestion(
            id=movie.id,
            slug=movie.slug,
            title=movie.title,
            status=derive_canonical_status(movie),
            release_date=movie.release_date,
        )
        for movie in matches
    ]


@router.get("/dashboard", response_model=DiscoveryDashboardResponse)
def discovery_dashboard(response: Response, db: Session = Depends(get_db)):
    found = build_discovery(db)
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=600"
    return DiscoveryDashboardResponse(
        trending_by_genre=found["genres"],
        trending_by_franchise=found["series"],
        editorial_collections={name: [_serialize_summary_fast(movie) for movie in films] for name, films in found["shelves"].items()},
    )
