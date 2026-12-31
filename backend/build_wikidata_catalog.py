"""Rebuild the bundled film catalog from Wikidata (CC0 structured data).

Maintenance command, never run by the web service:
    python build_wikidata_catalog.py [--cache DIRECTORY]

Wikidata limits how fast anyone may read it, so this takes several minutes. With
--cache, finished batches are kept and an interrupted run continues from there.
Only films with a dated release, a length, a genre and a language are kept, so
every filter the app offers works on every bundled film. Nothing is guessed.
"""
import argparse
import gzip
import hashlib
import json
import re
import time
from datetime import date
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

OUTPUT = Path(__file__).parent / "app" / "data" / "wikidata_catalog.json"
HEADERS = {"User-Agent": "film-catalog-builder/1.0", "Accept-Encoding": "gzip"}
FILM_CLASSES = ("Q11424", "Q202866", "Q29168811")  # film, animated film, animated feature film
MINIMUM_SITELINKS = 45
MINUTES = "http://www.wikidata.org/entity/Q7727"
HOURS = "http://www.wikidata.org/entity/Q25235"
SECONDS = "http://www.wikidata.org/entity/Q11574"

# First matching words win per rule; one Wikidata genre may map to several.
GENRE_RULES = (
    (r"\baction\b|martial arts|superhero|swashbuckler|kung fu", "Action"),
    (r"adventure|swashbuckler|treasure", "Adventure"),
    (r"animat|anime", "Animation"),
    (r"comedy|parody|satir|slapstick|comedic", "Comedy"),
    (r"crime|gangster|heist|mafia|film noir|neo-noir|police", "Crime"),
    (r"documentary", "Documentary"),
    (r"drama|melodrama|biographical|coming-of-age|tragedy|teen film|lgbt", "Drama"),
    (r"children|family", "Family"),
    (r"fantas|fairy tale|sword and sorcery", "Fantasy"),
    (r"histor|period|epic film|biographical|costume", "History"),
    (r"horror|slasher|zombie|vampire|monster|ghost|splatter", "Horror"),
    (r"music|opera|concert", "Music"),
    (r"mystery|detective|whodunit|giallo", "Mystery"),
    (r"romance|romantic|love", "Romance"),
    (r"science fiction|sci-fi|cyberpunk|space opera|dystopian|time travel|post-apocalyptic|kaiju", "Science Fiction"),
    (r"thriller|suspense|spy film|disaster", "Thriller"),
    (r"\bwar\b|anti-war", "War"),
    (r"western", "Western"),
)
# Wikidata also files films under studio line-ups and critics' lists.
NOT_A_SERIES = re.compile(r"\blist\b|feature films?$|greatest|\bbest\b|\btop \d|\bBBC\b|\bAFI\b|registry|award|filmography|films? of\b|studios?\b", re.I)
EXCLUDED_GENRES = re.compile(r"pornograph|erotic|sexploitation|propaganda|short film", re.I)
FALSE_MATCHES = re.compile(r"non-fiction|period drama$", re.I)


def get_json(url, params):
    """One request at a time, waiting as long as the public service asks."""
    for attempt in range(6):
        try:
            with urlopen(Request(f"{url}?{urlencode(params)}", headers=HEADERS), timeout=60) as response:
                body = response.read()
                payload = json.loads(gzip.decompress(body) if response.headers.get("Content-Encoding") == "gzip" else body)
            if "error" not in payload:
                return payload
            wait = 5  # maxlag: the replicas are busy
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504}:
                raise
            delay = error.headers.get("Retry-After", "")
            wait = max(int(delay) if delay.isdigit() else 0, 15 * (attempt + 1))
        except OSError:
            wait = 5 * (attempt + 1)
        time.sleep(min(wait, 90))
    raise SystemExit("Wikidata is busy. Try again later; the existing catalog was not changed.")


def film_ids():
    found = {}
    for film_class in FILM_CLASSES:
        query = f"SELECT DISTINCT ?film ?links WHERE {{ ?film wdt:P31 wd:{film_class}; wikibase:sitelinks ?links. FILTER(?links>={MINIMUM_SITELINKS}) }}"
        for row in get_json("https://query.wikidata.org/sparql", {"format": "json", "query": query})["results"]["bindings"]:
            found[row["film"]["value"].rsplit("/", 1)[-1]] = int(row["links"]["value"])
    return found


def entities(ids, props, cache, max_lag=5):
    ids = sorted(ids)
    result = {}
    for start in range(0, len(ids), 50):
        batch = "|".join(ids[start:start + 50])
        saved = cache / f"{hashlib.sha256((props + batch).encode()).hexdigest()}.json" if cache else None
        if saved and saved.exists():
            found = json.loads(saved.read_text(encoding="utf-8"))
        else:
            found = get_json("https://www.wikidata.org/w/api.php", {"action": "wbgetentities", "format": "json",
                "ids": batch, "props": props, "languages": "en|mul", **({"maxlag": max_lag} if max_lag else {})})["entities"]
            if saved:
                saved.write_text(json.dumps(found), encoding="utf-8")
            time.sleep(1)
        result.update(found)
        print(f"{min(start + 50, len(ids))}/{len(ids)}", flush=True)
    return result


def labels(ids):
    """English names, falling back to Wikidata's language-independent label."""
    ids, names = sorted(ids), {}
    for start in range(0, len(ids), 400):
        values = " ".join(f"wd:{item}" for item in ids[start:start + 400])
        query = f'SELECT ?item ?name (LANG(?name) AS ?lang) WHERE {{ VALUES ?item {{ {values} }} ?item rdfs:label ?name. FILTER(LANG(?name) IN ("en", "mul")) }}'
        for row in get_json("https://query.wikidata.org/sparql", {"format": "json", "query": query})["results"]["bindings"]:
            key = row["item"]["value"].rsplit("/", 1)[-1]
            if row["lang"]["value"] == "en" or key not in names:
                names[key] = row["name"]["value"]
        print(f"names {min(start + 400, len(ids))}/{len(ids)}", flush=True)
        time.sleep(1)
    return names


def text(entity, field):
    values = entity.get(field, {})
    return (values.get("en") or values.get("mul") or {}).get("value")


def claims(entity, prop):
    """Best-ranked, known values only."""
    rows = [c for c in entity.get("claims", {}).get(prop, []) if c.get("rank") != "deprecated" and c["mainsnak"].get("snaktype") == "value"]
    preferred = [c for c in rows if c.get("rank") == "preferred"]
    return [c["mainsnak"]["datavalue"]["value"] for c in preferred or rows]


def linked(entity, prop, limit=99):
    return [value["id"] for value in claims(entity, prop)[:limit]]


def release_date(entity):
    exact = [value["time"][1:11] for value in claims(entity, "P577") if value["precision"] >= 11]
    return min(exact) if exact else None


def runtime(entity):
    for value in claims(entity, "P2047"):
        amount = float(value["amount"])
        minutes = {MINUTES: amount, HOURS: amount * 60, SECONDS: amount / 60}.get(value["unit"])
        if minutes and 45 <= minutes <= 300:
            return round(minutes)
    return None


def map_genres(labels, animated):
    if any(EXCLUDED_GENRES.search(label) for label in labels):
        return []
    result = {"Animation"} if animated else set()
    for label in labels:
        if FALSE_MATCHES.search(label):
            label = label.replace("non-fiction", "").replace("period drama", "historical drama")
        result.update(genre for pattern, genre in GENRE_RULES if re.search(pattern, label, re.I))
    return sorted(result)


def slugify(title, year):
    import unicodedata
    plain = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower().replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-") or "film", year


def main():
    parser = argparse.ArgumentParser(description="Rebuild the bundled film catalog from Wikidata.")
    parser.add_argument("--cache", type=Path)
    cache = parser.parse_args().cache
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    links = film_ids()
    films = entities(links, "labels|descriptions|claims", cache)
    references, spoken = set(), set()
    for film in films.values():
        spoken.update(linked(film, "P364", 3))
        for prop, limit in (("P136", 99), ("P57", 3), ("P58", 2), ("P161", 4), ("P272", 2), ("P179", 6)):
            references.update(linked(film, prop, limit))
    names = labels(references)
    codes = {key: (claims(value, "P218") or [None])[0] for key, value in entities(spoken, "claims", cache).items()}

    rows, skipped, used = [], {}, set()
    for qid, film in sorted(films.items(), key=lambda item: (-links[item[0]], item[0])):
        title, released, minutes = text(film, "labels"), release_date(film), runtime(film)
        animated = bool({"Q202866", "Q29168811"} & set(linked(film, "P31")))
        genres = map_genres([names[g] for g in linked(film, "P136") if g in names], animated)
        languages = [codes[code] for code in linked(film, "P364", 3) if codes.get(code)]
        missing = [name for name, value in (("title", title), ("date", released), ("length", minutes), ("genre", genres), ("language", languages)) if not value]
        if not missing and released > date.today().isoformat():
            missing = ["released"]
        if missing:
            for name in missing:
                skipped[name] = skipped.get(name, 0) + 1
            continue
        base, year = slugify(title, released[:4])
        slug = next(option for option in (base, f"{base}-{year}", f"{base}-{qid.lower()}") if option not in used)
        used.add(slug)
        imdb = next((value for value in claims(film, "P345") if re.fullmatch(r"tt\d+", value)), None)
        people = lambda prop, limit: [names[i] for i in linked(film, prop, limit) if i in names]
        rows.append({"qid": qid, "slug": slug, "title": title, "release_date": released, "runtime": minutes,
            "genres": genres, "languages": languages, "description": text(film, "descriptions"), "imdb_id": imdb,
            "directors": people("P57", 3), "writers": people("P58", 2), "cast": people("P161", 4),
            "studios": people("P272", 2), "series": next((name for name in people("P179", 6) if not NOT_A_SERIES.search(name)), None), "sitelinks": links[qid]})
    OUTPUT.parent.mkdir(exist_ok=True)
    body = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows)
    OUTPUT.write_text('{"source":"Wikidata","license":"CC0-1.0","retrieved":"%s","films":[\n%s\n]}\n' % (date.today().isoformat(), body), encoding="utf-8")
    print(f"Kept {len(rows)} of {len(links)} films; missing fields: {skipped}")


if __name__ == "__main__":
    main()
