# Search and film details

## Search

`GET /api/search` ranks films; `GET /api/search/instant` returns the best few films and people as someone types. Both use `backend/app/services/search_engine.py`, an in-process index built from stored rows. It checks for catalog changes at most every five seconds and rebuilds when the film count, newest id or latest update time changes.

- Every meaningful word must match: title, people, characters, series, studio, genre, year or decade, places, themes or story text. Words are never hard filters, so `1917` finds the film first and films from that year after it.
- Accents, punctuation and joined words are forgiven (`amelie`, `spiderman`). A word found nowhere is corrected to the closest title or person word, and the page says so.
- With three or more words and no complete match, films matching at least 60% of them are shown and labelled as partial.
- Filters, sorting and paging run in SQL; only the requested page of films is loaded.

`GET /api/movies/{id}/related` lists films sharing a series, people or genres, each with its reason.

`GET /api/movies/browse` keeps its literal text matching for the library page.

## Film details

`backend/enrich_film_details.py` adds cast with characters, crew, runtime, scores, production facts and story text. It needs no API key.

```sh
cd backend
venv/bin/python enrich_film_details.py            # report matches only
venv/bin/python enrich_film_details.py --apply    # credits, facts and introductions
venv/bin/python enrich_film_details.py --plots    # plots, one article at a time
```

Films match by TMDB id or Wikidata id only, never by title, and existing credits are kept. Both steps save as they go and can be stopped and run again. Facts come from Wikidata (CC0). Introductions and plots are Wikipedia excerpts (CC BY-SA 4.0), so the film page always shows the article link and licence. Scores and money figures are as recorded on Wikidata and can lag behind their original source. One is corrected by hand in the live library: the budget of *The Blues Brothers*, $27.5 million according to the AFI Catalog, where Wikidata has $270,000.

## New films every day

`.github/workflows/new-films.yml` runs once a day, and by hand from the Actions tab. It adds up to 40 newly popular films from TMDB, corrects dates, status and missing artwork for films that are not out yet, then fetches their details and plots. Films released in the last 120 days are checked again, because plots and earnings are written after a release.

It needs two repository secrets: `TMDB_API_KEY`, and `CATALOG_DATABASE_URL` for a database role that can only read and write the `movies` table. To see what a run would do without saving: `python add_new_films.py`.

## Demo films

Demo entries carry stock photos. Homepage, discovery and related-film selections leave them out whenever the catalog holds a real film, and rankings list them last.

## Motion

Motion is CSS only, plus React's `ViewTransition` for the poster that travels from a card to its film page. All of it stops under `prefers-reduced-motion`, and content stays visible if nothing runs.

## Page colours

Film pages, genre pages and the opening screen take their colours from a film still.

- `frontend/lib/film-tint.ts` reads a small TMDB still on the server with `sharp`, finds its main hue and a contrasting one, and remembers the answer in memory. Other image hosts are never fetched. If the still cannot be read within 2.5 seconds the page keeps the house colours.
- `frontend/lib/film-light.ts` turns the two hues into a palette with fixed lightness, so text contrast does not depend on the film. `tests/film-light.spec.ts` checks this for every hue.
- The opening screen shows six films, chosen each day from the best-reviewed and most recognised films with the most vivid stills.
- `frontend/styles/screen.css` holds the current design. It is loaded last and builds on the older stylesheets.
