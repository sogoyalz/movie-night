# Movie Night host

One person types "tired, nothing sad, under 2 hours". The host turns that into choices they can check and save, the room votes, and the reveal shows how fairly the winner treats everyone.

## What the AI does, and does not do

| Step | Who does it |
|---|---|
| Read a typed mood into genres, limits and years | Cloudflare Workers AI when enabled, otherwise plain rules |
| Check and save those choices | The person |
| Rank films and score how well each fits | Fixed code in `backend/app/services/night_matching.py` |
| Explain a match or a compromise | The same scores that did the ranking |

The model receives only the typed message (280 characters at most) and a fixed instruction. It never receives names, votes, other people's choices or any film data. Its reply must use a fixed list of genres, languages and numbers. Anything else is rejected and the rules take over, so a prompt injection can at worst suggest odd filters to the person who wrote it. Lengths and years that a person types are always read by code, not by the model. Messages are not stored.

The host works without a provider. The rules cover common phrasing, and the page says when a request was not understood or cannot be searched, such as an actor or a streaming service.

## Fairness

1. Films that break fewer people's limits come first. A missing fact never counts as meeting a limit.
2. Taste is the share of possible genre overlap between a film and a person's picks and favourites.
3. The group score averages the mean taste with the least happy person's taste, so nobody is simply outvoted.
4. Each series appears once. Equally good films rotate between rounds.

A person's percentage is their taste share, halved if the film breaks one of their limits. After the reveal, the room sees each percentage. It never sees anyone's choices, limits or ballots. In a two-person room, people may still guess what is behind a low score.

## Film data

`backend/app/data/wikidata_catalog.json` holds facts from Wikidata, whose structured data is CC0. An empty database is filled from it. Rebuild it with `python build_wikidata_catalog.py --cache DIRECTORY`; this takes several minutes because Wikidata limits request rates. Wikidata has gaps and errors, and its genres are broad. Popularity is the number of Wikipedia language editions covering a film. The app draws its own posters from genre, year and title.

TMDB's API terms do not allow its content in AI applications without permission, so AI reading stays off whenever `TMDB_API_KEY` is set. A database already filled from TMDB is not changed. Start with an empty database to use the new catalog.

## Turning on AI reading

Set these for the backend only:

```text
ENABLE_HOST_AI=true
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_API_TOKEN=...   (Workers AI permission only)
HOST_AI_CALLS_PER_DAY=120
```

Requests are limited to 12 per person every 10 minutes, two at once, and `HOST_AI_CALLS_PER_DAY` per process. The process count restarts with the server, so also rely on the provider's free daily allowance. Automated tests use a stand-in. **Reading quality with the real model has not been measured yet**; do that before making accuracy claims.
