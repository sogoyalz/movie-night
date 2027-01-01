# Free portfolio deployment

This is a portfolio setup, not the full production topology. [Production candidate](PRODUCTION_CANDIDATE.md) describes that one, with shared Redis limits, durable deletion receipts and recovery. The free setup differs in two ways:

- **Rate limits are kept in memory.** `SINGLE_INSTANCE=true` declares that one API process serves all traffic, so Redis is not needed. Limits reset whenever that process restarts, including after the free service sleeps. Do not enable it with several instances or workers; startup refuses `WEB_CONCURRENCY` above 1. If `REDIS_URL` is set, Redis is used and an outage still blocks sign-in.
- **Deletion receipts live in a separate database.** The free server has no permanent disk, so each signed receipt is added to a second Neon project through `ERASURE_LEDGER_URL`. Restoring the main database cannot undo it. See [Backups and alerts](BACKUPS_AND_ALERTS.md).

`backend/tests/test_free_hosting.py` starts the API with the settings in `render.free.yaml` and checks browsing, accounts, watchlists and sign-in limits.

The supported free layout is Vercel Hobby for the Next.js frontend, Render Free for the Python API, and Neon Free for persistent PostgreSQL. Configure database and hosting accounts separately; no project identity or credentials are included in this repository. Stay within each provider's free limits; do not enable paid upgrades automatically.

## Database

The repository's `neon.ts` declares an empty policy: PostgreSQL only, with no additional services. The local `.neon` link and environment files are ignored by Git. `neon deploy` applies this policy; it does not host the website or run Alembic migrations.

Link your own database project and choose the intended branch. Preserve existing local Compose settings when pulling credentials: use a separate ignored `.env.neon` file. Keep database credentials server-side. The Python backend accepts `postgres://`, `postgresql://`, and `postgresql+psycopg://` URLs. Use Neon's direct connection string with TLS for this deployment because startup runs schema migrations on the same URL. The API uses a small connection pool and verifies connections before reuse.

## API

Create a Render Blueprint using `render.free.yaml` instead of the paid `render.yaml`. The free file explicitly selects `plan: free` and has no disk. Supply:

- `DATABASE_URL`: the direct Neon URL with TLS enabled.
- `PROXY_SHARED_SECRET`: a randomly generated secret of at least 32 characters, shared only with the frontend server.
- `ERASURE_LEDGER_KEY`: a different randomly generated secret of at least 32 characters.
- `ERASURE_LEDGER_URL`: a login to the separate receipts database that may only add rows.
- `CORS_ORIGINS`: a JSON array containing the exact production frontend HTTPS origin.
- `TRUSTED_HOSTS`: a JSON array containing the assigned API hostname plus `localhost` and `127.0.0.1` for health checks.

The blueprint generates separate application and admin secrets. The entrypoint runs Alembic before serving requests. On a new empty database, startup loads the bundled catalog of real films (Wikidata, CC0), as one leased maintenance job. It carries no ratings, forecasts, or streaming availability. Local accounts and private watchlists are not uploaded automatically.

The movie night host reads typed requests with built-in rules by default. To add the optional language model, set `ENABLE_HOST_AI`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` on the API service; see [AI_HOST.md](AI_HOST.md). Leave `TMDB_API_KEY` empty when it is on.

Periodic refresh and continuous job polling are disabled to avoid keeping the free database awake. Submitted maintenance jobs remain queued until a worker is deliberately run; public browsing, accounts, recommendations, and movie nights do not depend on these jobs. Do not configure provider refresh keys for synchronous startup: large imports should be run separately. Offsite SQLite backup scripts are not used with PostgreSQL.

## Frontend

Import the GitHub repository on Vercel Hobby, choose the `frontend` root directory, and set the framework to Next.js. Configure server-only `API_BASE_URL` with the Render API HTTPS URL and `PROXY_SHARED_SECRET` with the identical backend value. Also set `TRUSTED_CLIENT_IP_HEADER=x-real-ip`, which Vercel sets to the visitor's address; without it all visitors share one per-address limit. Use that value only on Vercel. Update the backend's allowed origin to the final Vercel production URL. Preview URLs are not automatically allowed to perform authenticated writes.

## Publishing

Every commit on `main` is checked and then published by the last job in `.github/workflows/ci.yml`: the API first, then the website once the API reports the new commit, then `scripts/check_live.py`. The API restarts only when something in `backend/` changed. If a check or the API fails, the website stays as it was. Only the newest commit is published.

Create a GitHub environment named `production`, limited to the `main` branch, with these secrets:

- `RENDER_DEPLOY_HOOK`: the API service's deploy hook, from its Render settings.
- `VERCEL_TOKEN`: a Vercel token limited to the team that owns the website. It expires, so note the date.
- `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: from `.vercel/project.json` after `vercel link`.

Then set the repository variables `SITE_URL`, `API_URL` and `PUBLISH`. Publishing happens only while `PUBLISH` is `on`.

## Verification before adding the URL to a resume

Verify public HTTPS, readiness, catalog browsing, recommendation filters, account creation, watchlist persistence after a backend restart, and a two-person movie night. Confirm no credentials are exposed in browser responses or committed files. Local PostgreSQL compatibility is exercised by `tests/postgres_smoke.py` in CI, separately from the SQLite suite.

Free services have quotas and cold starts. Render may sleep after inactivity, so the first request can be slow. Do not use keep-alive pings to bypass free-tier sleeping. This is a portfolio deployment, not an always-on availability commitment.

Official references: [Render free limits](https://render.com/docs/free), [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Neon plans](https://neon.com/pricing).

## The server key

`SECRET_KEY` encrypts the keys behind two-step sign-in, so it must be random, at least 32 characters long and kept somewhere safe. Without a proper one, two-step sign-in stays unavailable. If it is ever replaced, people who use two-step sign-in need their recovery code to get back in.
