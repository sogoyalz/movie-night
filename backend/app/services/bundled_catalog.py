"""The film catalog that ships with the app: verified Wikidata facts, CC0."""
import json
from datetime import date
from pathlib import Path

from app.models.movie import Movie
from app.services.catalog_assistant import LANGUAGE_CODES

CATALOG = Path(__file__).parent.parent / "data" / "wikidata_catalog.json"
SOURCE = "wikidata"
_LANGUAGE_NAMES = {code: name for name, code in LANGUAGE_CODES.items()}


def is_bundled(movie: Movie) -> bool:
    metadata = movie.provider_metadata if isinstance(movie.provider_metadata, dict) else {}
    return metadata.get("catalog_source") == SOURCE


def bundled_movies() -> list[Movie]:
    """Films only: no views, sentiment, revenue or forecasts exist for them."""
    payload = json.loads(CATALOG.read_text(encoding="utf-8"))
    movies = []
    for film in payload["films"]:
        metadata = {"catalog_source": SOURCE, "wikidata_id": film["qid"], "runtime": f"{film['runtime']} min",
            "original_language": film["languages"][0], "catalog_verified_at": payload["retrieved"],
            "language": ", ".join(_LANGUAGE_NAMES[code] for code in film["languages"] if code in _LANGUAGE_NAMES) or None}
        if film["imdb_id"]:
            metadata["imdb_id"] = film["imdb_id"]
        movies.append(Movie(
            # Negative identifiers cannot collide with TMDB's; demo films use -1 to -16.
            tmdb_id=-int(film["qid"][1:]), slug=film["slug"], title=film["title"],
            release_date=date.fromisoformat(film["release_date"]), status="released",
            overview=film["description"], genres=film["genres"], tmdb_popularity=float(film["sitelinks"]),
            provider_metadata={key: value for key, value in metadata.items() if value},
            enrichment_data={"directors": film["directors"], "writers": film["writers"], "cast": film["cast"],
                "studios": film["studios"], "franchise": film["series"], "streaming_on": []}))
    return movies
