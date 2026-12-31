# Movie Match — first recommendation milestone

Movie Match is available at `/recommendations`, linked from the main navigation. This implementation replaces the disabled recommendations page and chat placeholder with a focused, catalog-backed conversation.

## Supported experience

- Search exact catalog titles and choose favourites; five is a useful starting point, not a requirement.
- Ask for genres, supported languages, and maximum runtime: `English science fiction under two hours`.
- Refine a request: `No horror`, `Comedy instead`, `Any language`, `No runtime limit`.
- Ask `something like Inception` using an exact, unambiguous released catalog title. Use the picker for remakes or spelling differences.
- Inspect the applied filters, edit them directly, and request another shortlist.
- Ask `show more` to exclude recently shown titles. Starting over clears the conversation and filters, while retaining explicitly saved taste.
- Like or dismiss recommendations. Signed-in feedback is stored against the authenticated account; guest feedback exists only while the page is mounted.
- Save recommendations to the existing private watchlist. Signed-in recommendations exclude movies marked watched and movies dismissed by that account.

## How ranking works

The server first restricts candidates to released movies and applies hard genre, language, and runtime filters. Unknown runtime or language never satisfies an active constraint. Included genres/languages use OR semantics; excluded genres remove any matching title.

Among eligible candidates, the strongest genre Jaccard similarity to a favourite ranks first. Stored TMDB popularity breaks ties, then the movie ID makes ordering reproducible. Explanations are generated from those exact facts. A dislike excludes that movie; it does not infer that every movie in its genre is disliked. With no favourites, popularity provides a transparent cold-start baseline.

This is `catalog-rules-v1`: a deterministic, content-based recommender with a focused language parser. It makes no model calls, has no API-key requirement, and does not claim general-purpose reasoning, learned embeddings, calibrated probabilities, or measured recommendation quality. Unsupported requests ask for clarification. The UI states its scope. Conversations are not persisted on the server.

## Boundaries and security

`POST /api/assistant/chat` accepts a maximum 500-character message, validated filters, at most 20 guest/reference favourites and 100 exclusions, and returns at most six real catalog titles. Signed-in chat obtains identity from the existing opaque session and verifies origin/CSRF. Feedback read/write endpoints never accept an account ID. All assistant responses are private/no-store. Existing API rate limiting remains in effect.

Migration `20260913_0005` introduces `movie_feedback` with account/movie ownership and cascading foreign keys. The development database and local Docker catalog are backed up before migration. Core dependencies are unchanged.

The current retrieval path scans released catalog rows. It is suitable for the current catalog, but not a claim of large-scale performance. Guest favourites used for ranking are bounded to the latest 20; account feedback is persisted. Recent-result exclusion is bounded, so extremely long chats can eventually repeat older picks.

Runtime and language coverage depend on actual imported provider data. Future full TMDB imports retain runtime and original language; OMDb imports retain reported languages. Existing missing fields are not fabricated. Streaming availability is not verified.
