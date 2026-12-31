# Backups and alerts

For the free setup: Vercel, Render and Neon. Both jobs run in a **private** GitHub repository, because backups hold account data and files made by a public repository's jobs can be downloaded by anyone signed in to GitHub. The private repository holds only the schedules and secrets; the tools are in this one.

## Backups

Neon keeps only six hours of history on the free plan. Once a day, `backend/postgres_backup.py`:

1. copies the whole database with a login that can only read;
2. restores the copy into an empty, temporary PostgreSQL and compares the row count of every table;
3. removes accounts that were deleted after the copy was made, using the receipts;
4. checks that the result matches the current database structure.

A copy is kept only if all of that works, for 30 days. So at most about a day of changes can be lost.

## Deletion receipts

When someone deletes an account, the API adds a signed receipt to a separate Neon project. The receipt is a random identifier, a time and a signature: no username. The API's login there may add receipts but not read, change or remove them. If the receipts database cannot be reached, the receipt waits in the main database and is sent at the next deletion or restart.

```sql
CREATE TABLE erasure_receipts (erasure_key text PRIMARY KEY, requested_at text NOT NULL, signature text NOT NULL);
-- API login: GRANT INSERT. Backup login: GRANT SELECT.
```

## Restoring for real

1. In the private repository, open the newest successful **Back up the database** run and download its file.
2. Create an empty Neon branch or project. Never restore over the live one.
3. In `backend`, set `RESTORE_URL` (the new, empty database), `ERASURE_LEDGER_URL` and `ERASURE_LEDGER_KEY`, then run `python postgres_backup.py restore FOLDER`. It needs `pg_restore` 18.
4. Point the API's `DATABASE_URL` at the new database and check sign-in, a watchlist and a film page.
5. Recreate the limited logins for the film job and the backups.

## Alerts

Every two hours `scripts/check_live.py` checks the server, the home page, a film page, the film library, and whether the daily film job ran and succeeded. A problem opens one issue in the private repository, which GitHub emails to its owner; the issue closes itself once everything is well. The check gives the free server time to wake, and is too rare to keep it awake.

A failed backup sends GitHub's own failure email and is reported the same way.
