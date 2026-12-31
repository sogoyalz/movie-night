"""Add sourced cast, crew, production facts and story text to stored films.

    python enrich_film_details.py               report what would be looked up
    python enrich_film_details.py --apply       fetch and save credits, facts and introductions
    python enrich_film_details.py --plots       then fetch plots, one article at a time

Needs no API key. Films are matched only by identifier: their TMDB id on
Wikidata, or the Wikidata id of a bundled film. Titles are never used to guess a
match, and existing credits are never replaced. Safe to run again.
"""
import argparse
import json
import re
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import unquote

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.movie import Movie
from app.services.film_facts import split_article
from app.services.provider_metadata import normalize_metadata
from build_wikidata_catalog import NOT_A_SERIES, claims, entities, get_json, labels, linked, release_date, runtime, text

USD = "http://www.wikidata.org/entity/Q4917"
REVIEWERS = {"Q105584": "rotten_tomatoes", "Q150248": "metascore", "Q37312": "imdb_rating"}
PEOPLE = {"directors": "P57", "writers": "P58", "producers": "P162", "composers": "P86",
          "cinematographers": "P344", "editors": "P1040"}
PLACES = {"based_on": "P144", "filming_locations": "P915", "set_in": "P840", "subjects": "P921",
          "countries": "P495", "languages": "P364", "studios": "P272", "series": "P179"}
# Plots, prizes and earnings are mostly written in the months after a release.
RECENT = timedelta(days=120)
ENGLISH_ARTICLE = "https://en.wikipedia.org/wiki/"


def match_films(movies):
    """Map stored film ids to Wikidata ids. Ambiguous TMDB ids are left out."""
    matched, tmdb = {}, {}
    for movie in movies:
        stored = normalize_metadata(movie.provider_metadata).get("wikidata_id")
        if isinstance(stored, str) and re.fullmatch(r"Q[1-9][0-9]*", stored):
            matched[movie.id] = stored
        elif movie.tmdb_id > 0:
            tmdb[str(movie.tmdb_id)] = movie.id
    ids, found = sorted(tmdb), {}
    for start in range(0, len(ids), 300):
        values = " ".join(f'"{value}"' for value in ids[start:start + 300])
        query = f"SELECT ?id ?film WHERE {{ VALUES ?id {{ {values} }} ?film wdt:P4947 ?id }}"
        for row in get_json("https://query.wikidata.org/sparql", {"format": "json", "query": query})["results"]["bindings"]:
            found.setdefault(row["id"]["value"], set()).add(row["film"]["value"].rsplit("/", 1)[-1])
    matched.update({tmdb[key]: next(iter(films)) for key, films in found.items() if len(films) == 1})
    return matched


def cast_claims(entity, limit=14):
    rows = [c for c in entity.get("claims", {}).get("P161", [])
            if c.get("rank") != "deprecated" and c["mainsnak"].get("snaktype") == "value"]
    result = []
    for row in rows[:limit]:
        qualifiers = row.get("qualifiers", {})
        named = [q["datavalue"]["value"] for q in qualifiers.get("P4633", []) if q.get("snaktype") == "value"]
        roles = [q["datavalue"]["value"]["id"] for q in qualifiers.get("P453", []) if q.get("snaktype") == "value"]
        result.append((row["mainsnak"]["datavalue"]["value"]["id"], named[0] if named else None, roles[0] if roles else None))
    return result


def dollars(entity, prop):
    amounts = [float(value["amount"]) for value in claims(entity, prop) if value.get("unit") == USD]
    return round(max(amounts)) if amounts and max(amounts) >= 1000 else None


def review_scores(entity):
    """Only scores in each publication's own headline format."""
    patterns = {"rotten_tomatoes": r"(\d{1,3})\s?%", "metascore": r"(\d{1,3})(?:/100)?", "imdb_rating": r"(\d(?:\.\d)?)/10"}
    scores = {}
    for row in entity.get("claims", {}).get("P444", []):
        if row.get("rank") == "deprecated" or row["mainsnak"].get("snaktype") != "value":
            continue
        for reviewer in row.get("qualifiers", {}).get("P447", []):
            field = REVIEWERS.get(reviewer.get("datavalue", {}).get("value", {}).get("id"))
            match = field and re.fullmatch(patterns[field], str(row["mainsnak"]["datavalue"]["value"]).strip())
            if match and float(match[1]) <= (10 if field == "imdb_rating" else 100):
                scores[field] = match[1] + ("%" if field == "rotten_tomatoes" else "")
    return scores


def fetch_introductions(titles):
    """Opening sections for up to 20 articles in one request, keyed by requested title."""
    if not titles:
        return {}
    reply = get_json("https://en.wikipedia.org/w/api.php", {"action": "query", "format": "json", "formatversion": 2,
        "prop": "extracts", "explaintext": 1, "exintro": 1, "exlimit": 20, "redirects": 1, "titles": "|".join(titles)})["query"]
    renamed = {row["from"]: row["to"] for key in ("normalized", "redirects") for row in reply.get(key, [])}
    pages = {page["title"]: page.get("extract") or "" for page in reply.get("pages", [])}
    result = {}
    for title in titles:
        final = title
        for _ in range(3):
            final = renamed.get(final, final)
        result[title] = split_article(pages.get(final, ""))[0]
    return result


def fetch_plot(title):
    page = get_json("https://en.wikipedia.org/w/api.php", {"action": "query", "format": "json", "formatversion": 2,
        "prop": "extracts", "explaintext": 1, "exsectionformat": "wiki", "redirects": 1, "titles": title})["query"]["pages"][0]
    return split_article(page.get("extract") or "")[1]


def add_plots(db, limit):
    """Plots need one request per article, so they follow separately, best-known films first."""
    saved = 0
    for movie in db.scalars(select(Movie).order_by(Movie.tmdb_popularity.desc(), Movie.id)).all():
        metadata = normalize_metadata(movie.provider_metadata)
        facts = metadata.get("film_facts")
        if saved >= limit or not isinstance(facts, dict) or not facts.get("article_url") or "plot" in facts:
            continue
        title = unquote(facts["article_url"].removeprefix(ENGLISH_ARTICLE)).replace("_", " ")
        # An empty plot records that the article has none, so it is not asked for again.
        metadata["film_facts"] = {**facts, "plot": fetch_plot(title) or ""}
        movie.provider_metadata = metadata
        db.commit()
        saved += 1
        if saved % 25 == 0:
            print(f"plots {saved}", flush=True)
        time.sleep(.5)
    print(f"plots finished: {saved}")


def build_update(movie, entity, names, summary):
    """Merge sourced facts into copies of the stored JSON; stored credits win."""
    def named(ids, limit):
        return list(dict.fromkeys(names[item] for item in ids if item in names))[:limit]

    people = {key: named(linked(entity, prop), 6) for key, prop in PEOPLE.items()}
    places = {key: named(linked(entity, prop), 8) for key, prop in PLACES.items()}
    cast = [{"name": names[person], "character": role_name or names.get(role)}
            for person, role_name, role in cast_claims(entity) if person in names]
    title = entity.get("sitelinks", {}).get("enwiki", {}).get("title")
    websites = [value for value in claims(entity, "P856") if isinstance(value, str)]
    facts = {**{key: people[key] for key in ("producers", "composers", "cinematographers", "editors")},
        **{key: places[key] for key in ("based_on", "filming_locations", "set_in", "subjects", "countries", "languages")},
        "cast_roles": cast, "awards": named(linked(entity, "P166"), 12), "nominations": len(claims(entity, "P1411")),
        "budget_usd": dollars(entity, "P2130"), "box_office_usd": dollars(entity, "P2142"),
        "description": text(entity, "descriptions"), "official_website": websites[0] if websites else None,
        "wikidata_url": f"https://www.wikidata.org/wiki/{entity['id']}",
        "article_url": ENGLISH_ARTICLE + title.replace(" ", "_").replace("?", "%3F") if title else None,
        "summary": summary}

    credits = dict(movie.enrichment_data or {})
    series = [name for name in places["series"] if not NOT_A_SERIES.search(name)]
    sourced = {"cast": [row["name"] for row in cast], "directors": people["directors"], "writers": people["writers"],
               "studios": places["studios"][:5], "franchise": series[0] if series else None}
    for key, value in sourced.items():
        if value and not credits.get(key):
            credits[key] = value
    credits.setdefault("streaming_on", [])

    metadata = normalize_metadata(movie.provider_metadata)
    minutes, imdb = runtime(entity), [v for v in claims(entity, "P345") if re.fullmatch(r"tt\d+", str(v))]
    simple = {"wikidata_id": entity["id"], "imdb_id": imdb[0] if imdb else None, **review_scores(entity),
              "runtime": f"{minutes} min" if minutes else None, "language": ", ".join(places["languages"][:3]) or None}
    for key, value in simple.items():
        if value and not metadata.get(key):
            metadata[key] = value
    previous = metadata.get("film_facts")
    # An empty plot is dropped, so that an article written since then is asked again.
    if isinstance(previous, dict) and previous.get("plot"):
        facts["plot"] = previous["plot"]
    metadata["film_facts"] = {key: value for key, value in facts.items() if value or key == "plot"}
    return credits, metadata


def plausible(movie, entity):
    """A wrong identifier on Wikidata would show up as a very different year."""
    released = release_date(entity)
    return released is None or abs(int(released[:4]) - movie.release_date.year) <= 2


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="fetch details and save them")
    parser.add_argument("--plots", action="store_true", help="fetch missing plots for films that already have details")
    parser.add_argument("--refresh", action="store_true", help="also update films that already have details")
    parser.add_argument("--recent", action="store_true", help="also update films that are unreleased or came out lately")
    parser.add_argument("--limit", type=int, default=5000)
    parser.add_argument("--cache", type=Path, help="keep finished Wikidata batches here")
    args = parser.parse_args()
    if args.cache:
        args.cache.mkdir(parents=True, exist_ok=True)
    with SessionLocal() as db:
        if args.plots:
            return add_plots(db, args.limit)
        movies = [movie for movie in db.scalars(select(Movie).order_by(Movie.tmdb_popularity.desc(), Movie.id))
                  if args.refresh or (args.recent and movie.release_date >= date.today() - RECENT) or not normalize_metadata(movie.provider_metadata).get("film_facts")][:args.limit]
        matched = match_films(movies)
        print(json.dumps({"films_without_details": len(movies), "matched_by_identifier": len(matched)}))
        if not args.apply or not matched:
            return
        # A few dozen paced reads do not add to the query-index lag that maxlag reports,
        # and that lag can last hours. Real rate limits (429, Retry-After) still apply.
        found = entities(set(matched.values()), "labels|descriptions|claims|sitelinks", args.cache, max_lag=None)
        work = [(movie, found[matched[movie.id]]) for movie in movies
                if movie.id in matched and "claims" in found.get(matched[movie.id], {}) and plausible(movie, found[matched[movie.id]])]
        wanted = set()
        for _, entity in work:
            for prop in (*PEOPLE.values(), *PLACES.values(), "P166"):
                wanted.update(linked(entity, prop))
            for person, _, role in cast_claims(entity):
                wanted.update(item for item in (person, role) if item)
        names = labels(wanted)
        saved = 0
        for start in range(0, len(work), 20):
            batch = work[start:start + 20]
            titles = {entity["id"]: entity.get("sitelinks", {}).get("enwiki", {}).get("title") for _, entity in batch}
            introductions = fetch_introductions([title for title in titles.values() if title])
            for movie, entity in batch:
                movie.enrichment_data, movie.provider_metadata = build_update(movie, entity, names, introductions.get(titles[entity["id"]]))
            db.commit()
            saved += len(batch)
            print(f"saved {saved}/{len(work)}", flush=True)
            time.sleep(.5)


if __name__ == "__main__":
    main()
