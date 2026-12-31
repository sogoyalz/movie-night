# Movie Night rooms

A shared decision flow for 2–8 people: a signed-in host creates a room, friends join with an account or just a name, save personal preferences, vote privately on up to eight films, reveal aggregate matches, and select a winner.

## Rules

- Rooms and invitations expire after 24 hours. An invite has 256 bits of randomness; only its SHA-256 hash is stored. Share links place the token in a URL fragment, not in server request paths or query strings. The host can replace a lost invitation while the lobby is open; this invalidates old links without removing existing members.
- The invite is also shown as a QR code. It is drawn in the browser, so the link is never sent to a QR service.
- Someone without an account can join as a guest by choosing a name of up to 24 characters. Names must be unique in the room, and hidden or direction-changing characters are rejected. Guests save preferences and vote like anyone else; only accounts can host.
- A guest has their own cookie, limited to `/api/movie-nights`, that opens one room. It cannot open the watchlist, other rooms or any account page, and a guest cannot sign in. Access ends 24 hours after the room closes. The guest record, with its choices and votes, is deleted the next time anyone creates a room or joins as a guest, or when `retention.py --apply` runs. Removing a guest deletes them immediately.
- A guest who signs in and joins the same room while the lobby is open keeps their saved choices, and the guest seat is removed. After voting starts they continue as the guest.
- Only members can read a room. Each person sees their own preferences and ballot. Others see names and ballot-completion status, but no choices before reveal.
- Preferences accept up to five known genres and five released favourites. The candidate score combines the minimum and mean Jaccard genre similarity across nonempty member profiles, with stored popularity and movie ID as deterministic tie-breakers. Favourite films are excluded. Empty profiles add no constraints. This is a transparent heuristic, not a trained recommendation model.
- Starting requires at least two members and three eligible films. It freezes preferences, membership and the shortlist. Late invitations are explicitly rejected after voting begins. Existing members can reopen their room.
- Yes counts as approval, Pass is neutral, and any Veto excludes a film. Every member must vote on every candidate before the host can reveal. Votes can change during voting only.
- Reveal exposes aggregate counts only. Highest approval among non-vetoed films wins; equal counts remain tied. The host may choose any tied top match. If every film is vetoed, there is no winner; the host can return to the lobby to adjust the group and preferences. A selected winner is immutable.
- Starting from the website first saves the host’s current preferences. Unsaved choices are marked explicitly. Other members must save their own choices before the host starts.
- The host can return an unfinished voting/revealed round to the lobby. This clears every ballot and replaces the invitation. In the lobby the host can remove a member, which also replaces the invitation. The host cannot remove themselves, and selected or expired rooms cannot be restarted.
- Each ballot carries a round identifier. Requests from an older round are rejected, including delayed votes for a film that appears in both shortlists.
- Saving the winner uses the existing personal watchlist control. Selection never writes to other members' watchlists.

## Implementation

Routes: `/movie-night` and `/api/movie-nights`. The header and Movie Match page link to the feature. An open page asks `GET /{room}/version?after=<revision>`, and the server holds the request for up to 20 seconds until something in the room changes, then the page reloads the room. This passes through the normal site proxy and needs no WebSocket. Waiting requests hold no database connection or worker thread. The signal is per process; each waiting request also rechecks the database every three seconds, so changes made by another process arrive within about three seconds. One person can hold four requests and a process 500; beyond that the server answers at once and the page falls back to checking every three seconds. Updates stop for expiration, selection or lost access, pause while the tab is hidden, and back off with a visible message when the connection drops.

SQLAlchemy models and Alembic revisions `20260914_0007`, `20260915_0008`, `20261230_0016` and `20261230_0017` persist rooms, memberships and votes. Room-row writes serialize transitions against joins/votes/selection. A file-backed SQLite concurrent test verifies competing selections produce one success and one conflict. Create operations lock the account row and cap each host at ten unexpired rooms. Every mutation uses existing session/CSRF/origin protections; room responses are private/no-store.

## Original milestone verification


- 79 backend tests passed, including five room tests for membership, CSRF, rotation, expiry, late joins, private preferences/ballots, incomplete ballots, ties, vetoes, immutable winners, optional watchlists and concurrent selection.
- All 14 Playwright tests passed. The new two-context test creates an invitation, joins with a separate account, casts both complete ballots, reveals/selects a winner, checks the guest watchlist remains empty, and checks the winning screen at 390px.
- Frontend lint/typecheck passed (three existing image warnings). Migration check reports no missing schema operations.
- Evidence: `docs/verification/movie-night-*`.

Public invitations require an accessible deployed origin. A localhost link works only against the local app. The test workload does not certify large-room scale or production capacity. Host transfer and participant-initiated leave remain unsupported. An unavailable participant can be removed by the host after returning the unfinished round to the lobby.
