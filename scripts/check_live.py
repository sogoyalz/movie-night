"""Check the live site and its scheduled jobs. Prints each problem; exits 1 if there is any.

    python check_live.py --site https://... --api https://... [--repo owner/name]

With --repo, the daily film job is checked too.
Standard library only. GITHUB_TOKEN is optional and only raises GitHub's request limit.
"""
import argparse
from datetime import datetime, timedelta, timezone
import json
import os
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

WAKE_SECONDS = 180  # The free server sleeps when quiet and needs about a minute to start.
JOB_HOURS = 36      # Daily jobs may start late, so one missed day is reported, not one late hour.


def fetch(url, timeout=60, headers=None):
    with urlopen(Request(url, headers={"User-Agent": "movie-night-check", **(headers or {})}), timeout=timeout) as response:
        return response.read().decode()


def attempt(check, seconds=0, pause=15):
    """The problem a check reports, or None. Retries until the time is up."""
    end = time.monotonic() + seconds
    while True:
        try:
            return check()
        except HTTPError as error:
            problem = f"answered {error.code}"
        except (URLError, OSError, ValueError, KeyError) as error:
            problem = f"did not answer properly ({type(error).__name__})"
        if time.monotonic() >= end:
            return problem
        time.sleep(pause)


def api_ready(api):
    return None if json.loads(fetch(f"{api}/health/ready"))["ready"] is True else "is not ready"


def page_shows(url, words):
    return None if words in fetch(url) else f"does not show {words!r}"


def library_filled(site):
    total = json.loads(fetch(f"{site}/api/movies/browse?page_size=1&facets=false"))["total"]
    return None if total > 1000 else f"holds only {total} films"


def daily_job(repo, now):
    token = os.getenv("GITHUB_TOKEN")
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    base = f"https://api.github.com/repos/{repo}/actions/workflows/new-films.yml"
    if json.loads(fetch(base, headers=headers))["state"] != "active":
        return "is switched off"
    runs = json.loads(fetch(f"{base}/runs?status=completed&per_page=1", headers=headers))["workflow_runs"]
    return job_problem(runs[0] if runs else None, now)


def job_problem(run, now):
    if run is None:
        return "has never run"
    if run["conclusion"] != "success":
        return f"ended with {run['conclusion']!r}: {run['html_url']}"
    age = now - datetime.fromisoformat(run["created_at"].replace("Z", "+00:00"))
    return f"last ran {age.total_seconds() / 3600:.0f} hours ago" if age > timedelta(hours=JOB_HOURS) else None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--site", required=True)
    parser.add_argument("--api", required=True)
    parser.add_argument("--repo")
    args = parser.parse_args()
    results = {
        "The server": attempt(lambda: api_ready(args.api), WAKE_SECONDS),
        "The home page": attempt(lambda: page_shows(args.site, "Movie Night"), 30),
        "A film page": attempt(lambda: page_shows(f"{args.site}/movies/inception", "Inception (2010)"), 30),
        "The film library": attempt(lambda: library_filled(args.site), 30),
    }
    if args.repo:
        results["The daily film job"] = attempt(lambda: daily_job(args.repo, datetime.now(timezone.utc)), 30)
    for name, problem in results.items():
        print(f"- {name} {problem}" if problem else f"- {name}: fine")
    raise SystemExit(1 if any(results.values()) else 0)


if __name__ == "__main__":
    main()
