"""Add newly popular films from TMDB and keep unreleased films up to date.

    python add_new_films.py             report what would change
    python add_new_films.py --apply     save it

Needs TMDB_API_KEY. Meant to run once a day. Only the movies table is read or
written, so the database account it uses needs no access to anything else.
Existing titles, addresses, descriptions and credits are never replaced.
"""
import argparse
import re
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.movie import Movie
from app.services import tmdb
from app.services.provider_metadata import normalize_metadata

UPCOMING_DAYS, RECENT_DAYS = 730, 270
UPCOMING_PAGES, RECENT_PAGES = 12, 10
# One strange day at the provider should not flood the library.
MOST_PER_RUN = 40
MIN_POPULARITY, MIN_VOTES, MIN_MINUTES = 5, 20, 60


def discover(today):
    """Popular recent and coming films, one entry per TMDB id."""
    windows = [(today + timedelta(days=1), today + timedelta(days=UPCOMING_DAYS), UPCOMING_PAGES),
               (today - timedelta(days=RECENT_DAYS), today, RECENT_PAGES)]
    found = {}
    for start, end, pages in windows:
        for page in range(1, pages + 1):
            reply = tmdb._tmdb_get("discover/movie", sort_by="popularity.desc", include_adult="false", page=page,
                **{"primary_release_date.gte": start.isoformat(), "primary_release_date.lte": end.isoformat()})
            found.update({film["id"]: film for film in reply["results"] if isinstance(film.get("id"), int)})
            if page >= reply.get("total_pages", 0):
                break
    return found


def fetch_all(ids, **params):
    """Details by id. A film that cannot be fetched is left for tomorrow."""
    def one(film_id):
        try:
            return film_id, tmdb._tmdb_get(f"movie/{film_id}", **params)
        except RuntimeError as error:
            print(f"skipped {film_id}: {error}")
            return film_id, None
    with ThreadPoolExecutor(6) as pool:
        return {film_id: film for film_id, film in pool.map(one, ids) if film}


def identifiers(film):
    ids = film.get("external_ids") or {}
    patterns = {"imdb_id": r"tt\d{7,10}", "wikidata_id": r"Q[1-9]\d*"}
    return {key: ids[key] for key, pattern in patterns.items() if re.fullmatch(pattern, str(ids.get(key) or ""))}


def reason_to_skip(film, today):
    released = tmdb._parse_date(film.get("release_date"))
    title = (film.get("title") or "").strip()
    if not title or len(title) > 255 or released is None:
        return "no title or date"
    if film.get("adult"):
        return "adult"
    if not film.get("poster_path") or not film.get("overview") or not film.get("genres"):
        return "no poster, description or genre"
    if not (film.get("credits") or {}).get("cast"):
        return "no cast"
    if 0 < (film.get("runtime") or 0) < MIN_MINUTES:
        return "short film"
    if tmdb._popularity(film.get("popularity")) < MIN_POPULARITY:
        return "little interest"
    if released <= today and (film.get("vote_count") or 0) < MIN_VOTES:
        return "few votes"
    return None


def build_film(film, used_slugs):
    released, title = tmdb._parse_date(film["release_date"]), film["title"].strip()
    base = tmdb._slugify(title)[:220].strip("-") or f"movie-{film['id']}"
    slug = next(name for name in (base, f"{base}-{released.year}", f"{base}-{film['id']}") if name not in used_slugs)
    credits = tmdb._build_enrichment_payload(film)
    if credits["franchise"]:
        credits["franchise"] = re.sub(r"\s+(Film )?Collection$", "", credits["franchise"])
    metadata = {"catalog_source": "tmdb", "catalog_verified_at": datetime.now(timezone.utc).isoformat(),
                "original_language": film.get("original_language"), **identifiers(film)}
    if film.get("runtime"):
        metadata["runtime"] = f"{film['runtime']} min"
    return Movie(tmdb_id=film["id"], slug=slug, title=title, release_date=released, status=tmdb._derive_status(released),
        poster_url=tmdb._image_url(film["poster_path"]), backdrop_url=tmdb._image_url(film.get("backdrop_path")),
        overview=film["overview"], genres=[genre["name"] for genre in film["genres"]],
        tmdb_popularity=tmdb._popularity(film.get("popularity")), enrichment_data=credits, provider_metadata=metadata)


def update_film(movie, film):
    """Refresh what changes before and around a release. Returns the names of changed fields."""
    changes = {}
    if film and (film.get("title") or "").strip().casefold() == movie.title.casefold():
        changes["tmdb_popularity"] = tmdb._popularity(film.get("popularity"))
        released = tmdb._parse_date(film.get("release_date"))
        # Films already out keep their date; TMDB sometimes swaps in a re-release.
        if released and movie.status != "released":
            changes["release_date"] = released
        for field, path in (("poster_url", "poster_path"), ("backdrop_url", "backdrop_path")):
            if not getattr(movie, field) and film.get(path):
                changes[field] = tmdb._image_url(film[path])
        if not movie.overview and film.get("overview"):
            changes["overview"] = film["overview"]
    changes["status"] = tmdb._derive_status(changes.get("release_date", movie.release_date))
    changed = [field for field, value in changes.items() if getattr(movie, field) != value]
    for field in changed:
        setattr(movie, field, changes[field])
    return changed


def run(db, apply, today=None):
    today = today or date.today()
    movies = db.scalars(select(Movie)).all()
    found = discover(today)
    by_tmdb = {movie.tmdb_id: movie for movie in movies}

    unreleased = [movie for movie in movies if movie.status != "released"]
    current = fetch_all([movie.tmdb_id for movie in unreleased if movie.tmdb_id > 0])
    updated = Counter()
    for movie in {movie.id: movie for movie in [*unreleased, *(by_tmdb[key] for key in found if key in by_tmdb)]}.values():
        updated.update(update_film(movie, current.get(movie.tmdb_id) or found.get(movie.tmdb_id)))

    known = {(movie.title.casefold(), movie.release_date.year) for movie in movies}
    stored = [normalize_metadata(movie.provider_metadata) for movie in movies]
    known_ids = {metadata[key] for metadata in stored for key in ("imdb_id", "wikidata_id") if metadata.get(key)}
    slugs = {movie.slug for movie in movies}
    candidates = [film["id"] for film in sorted(found.values(), key=lambda film: -(film.get("popularity") or 0))
                  if film["id"] not in by_tmdb and (film.get("popularity") or 0) >= MIN_POPULARITY]
    details = fetch_all(candidates, append_to_response="credits,videos,images,external_ids")
    added, skipped = [], Counter()
    for film in (details[key] for key in candidates if key in details):
        reason = reason_to_skip(film, today)
        if not reason:
            name = (film["title"].strip().casefold(), int(film["release_date"][:4]))
            if name in known or known_ids & set(identifiers(film).values()):
                reason = "already in the library"
            elif len(added) >= MOST_PER_RUN:
                reason = "left for tomorrow"
        if reason:
            skipped[reason] += 1
            continue
        movie = build_film(film, slugs)
        slugs.add(movie.slug)
        known.add(name)
        known_ids.update(identifiers(film).values())
        added.append(movie)

    print("updated", dict(updated))
    print("skipped", dict(skipped))
    print(f"{'added' if apply else 'would add'} {len(added)}:", ", ".join(f"{movie.title} ({movie.release_date})" for movie in added))
    if apply:
        db.add_all(added)
        db.commit()
    else:
        db.rollback()
    return added


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="save the changes")
    args = parser.parse_args()
    if not settings.tmdb_api_configured:
        sys.exit("TMDB_API_KEY is not set")
    with SessionLocal() as db:
        run(db, args.apply)


if __name__ == "__main__":
    main()
