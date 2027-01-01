# Movie Night

Find a film, keep a private watchlist, and choose what to watch with friends.

Built with Next.js and TypeScript on the front, FastAPI and SQLAlchemy on the back.

## What it does

- **Browse:** a library of real films with filters, upcoming releases, and pages for directors, studios, genres and franchises.
- **Search:** ranked results for titles, people, characters, genres, decades and plot descriptions, with typo correction.
- **Film pages:** story, plot behind a spoiler toggle, cast with characters, production details and related films.
- **Guess the film:** one film a day, seen from very close, with a clue for every miss.
- **How films look:** a beginner’s guide to cinematography and colour grading, with one scene you can change yourself.
- **Movie Match:** suggestions from the films and genres you like, with a reason for each one.
- **Group Night:** a room for 2 to 8 people. Everyone says what they feel like, votes privately, and sees the match together.
- **Accounts:** private watchlists, optional two-step sign-in, recovery codes, data export and account deletion.

Attention scores and revenue figures are estimates, not validated predictions.

## Run it locally

You need Python 3.12 and Node.js 22.

```sh
cd backend
python3.12 -m venv venv
venv/bin/python -m pip install -r requirements-dev.txt
cp .env.example .env
venv/bin/python -m alembic upgrade head
venv/bin/python -m uvicorn main:app --reload
```

In another terminal:

```sh
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. An empty database fills itself with a bundled catalog of real films from Wikidata, so no API keys are needed.

To run everything in Docker instead, copy `.env.example` to `.env`, set `PROXY_SHARED_SECRET`, create `backend/.env`, and run `docker compose up --build`.

## Test it

```sh
cd backend
venv/bin/python -m unittest discover -s tests

cd ../frontend
npm run lint
npm run typecheck
npx playwright install chromium
npm test
```

Browser tests start their own servers on ports 8011 and 3011 with a temporary database.

## Guides

- [Architecture and supported scope](docs/SUPPORTED_ARCHITECTURE.md)
- [Search and film details](docs/SEARCH_AND_FILM_DETAILS.md)
- [Movie Match](docs/MOVIE_MATCH.md)
- [Group Night rooms](docs/MOVIE_NIGHT.md) and [the host](docs/AI_HOST.md)
- [Free hosting](docs/FREE_HOSTING.md), [backups and alerts](docs/BACKUPS_AND_ALERTS.md)
- [Full production setup](docs/PRODUCTION_CANDIDATE.md) and [operations](docs/OPERATIONS.md)

## Credits

Film data comes from [Wikidata](https://www.wikidata.org/) (CC0). Introductions and plots come from [Wikipedia](https://en.wikipedia.org/) (CC BY-SA 4.0). With a key configured, extra metadata and artwork come from [TMDB](https://www.themoviedb.org/); this product uses the TMDB API but is not endorsed or certified by TMDB.
