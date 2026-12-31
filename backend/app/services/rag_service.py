from __future__ import annotations

from pathlib import Path

from sqlalchemy.orm import Session

from app.models.movie import Movie
from app.repositories import movies as movie_repository
from app.services.catalog_enrichment import get_enrichment

CHROMA_PATH = Path(__file__).resolve().parents[2] / "chroma_db"
COLLECTION_NAME = "movie_pulse_catalog"
EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"

_embedder = None
_chroma_client = None
_collection = None


def initialize_rag_catalog(db: Session) -> dict[str, int | str]:
    collection = _get_collection()
    movies = movie_repository.list_movies(db)
    movie_ids = [movie.id for movie in movies]
    refreshed = refresh_embeddings(db, movie_ids)
    return {
        "collection": COLLECTION_NAME,
        "movies_seen": len(movies),
        "movies_embedded": refreshed,
    }


def refresh_embeddings(db: Session, movie_ids: list[int]) -> int:
    if not movie_ids:
        return 0

    collection = _get_collection()
    refreshed = 0

    for movie_id in movie_ids:
        movie = movie_repository.get_movie_by_id(db, movie_id)
        if movie is None:
            continue

        payload = _movie_payload(movie)
        document = payload["document"]
        metadata = payload["metadata"]
        existing = collection.get(ids=[str(movie.id)], include=["metadatas"])
        existing_signature = None
        if existing.get("metadatas"):
            existing_signature = existing["metadatas"][0].get("signature")
        if existing_signature == metadata["signature"]:
            continue

        embedding = _embed_texts([document])[0]
        collection.upsert(
            ids=[str(movie.id)],
            documents=[document],
            embeddings=[embedding],
            metadatas=[metadata],
        )
        refreshed += 1

    return refreshed


def get_movie_embedding(movie_id: int) -> list[float] | None:
    try:
        collection = _get_collection()
    except ModuleNotFoundError:
        return None
    result = collection.get(ids=[str(movie_id)], include=["embeddings"])
    embeddings = result.get("embeddings")
    if embeddings is None or len(embeddings) == 0:
        return None
    return embeddings[0]


def query_movies_by_embedding(
    db: Session,
    embedding: list[float],
    *,
    top_k: int = 10,
    exclude_movie_ids: set[int] | None = None,
) -> list[dict]:
    try:
        collection = _get_collection()
    except ModuleNotFoundError:
        return []
    result = collection.query(
        query_embeddings=[embedding],
        n_results=max(top_k + len(exclude_movie_ids or set()), top_k),
        include=["documents", "metadatas", "distances"],
    )

    matches: list[dict] = []
    excluded = exclude_movie_ids or set()
    ids = result.get("ids", [[]])[0]
    documents = result.get("documents", [[]])[0]
    metadatas = result.get("metadatas", [[]])[0]
    distances = result.get("distances", [[]])[0]

    for movie_id, document, metadata, distance in zip(ids, documents, metadatas, distances, strict=False):
        numeric_movie_id = int(movie_id)
        if numeric_movie_id in excluded:
            continue
        movie = movie_repository.get_movie_by_id(db, numeric_movie_id)
        if movie is None:
            continue
        matches.append(
            {
                "movie": movie,
                "document": document,
                "metadata": metadata,
                "distance": float(distance),
            }
        )
        if len(matches) >= top_k:
            break

    return matches


def _movie_payload(movie: Movie) -> dict[str, object]:
    enrichment = get_enrichment(movie)
    directors = ", ".join(enrichment.get("directors", []))
    genres = ", ".join(movie.genres)
    document = (
        f"Title: {movie.title}\n"
        f"Overview: {movie.overview or 'No overview available.'}\n"
        f"Genres: {genres or 'Unknown'}\n"
        f"Director: {directors or 'Unknown'}\n"
        f"Release Date: {movie.release_date.isoformat()}\n"
        f"Status: {movie.status}"
    )
    signature = "|".join(
        [
            movie.title,
            movie.overview or "",
            genres,
            directors,
            movie.release_date.isoformat(),
            movie.status,
        ]
    )
    return {
        "document": document,
        "metadata": {
            "movie_id": movie.id,
            "slug": movie.slug,
            "title": movie.title,
            "signature": signature,
        },
    }


def _get_collection():
    global _chroma_client, _collection
    if _collection is not None:
        return _collection

    import chromadb

    CHROMA_PATH.mkdir(parents=True, exist_ok=True)
    _chroma_client = chromadb.PersistentClient(path=str(CHROMA_PATH))
    _collection = _chroma_client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"description": "Movie Night movie catalog embeddings"},
    )
    return _collection


def _get_embedder():
    global _embedder
    if _embedder is None:
        from sentence_transformers import SentenceTransformer

        _embedder = SentenceTransformer(EMBEDDING_MODEL_NAME)
    return _embedder


def _embed_texts(texts: list[str]) -> list[list[float]]:
    model = _get_embedder()
    return model.encode(texts, normalize_embeddings=True).tolist()
