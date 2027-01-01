"""Ask Render to publish one commit, then wait until the live API reports it.

    RENDER_DEPLOY_HOOK=https://... python publish_api.py --api https://... --commit <full commit>

Standard library only. The hook is a password: it is never printed.
"""
import argparse
import json
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

WAIT_SECONDS = 20 * 60


def hook_address(hook, commit):
    parts = urlsplit(hook)
    if parts.scheme != "https" or parts.hostname != "api.render.com" or not parts.query:
        raise SystemExit("RENDER_DEPLOY_HOOK is missing or is not a Render deploy hook.")
    return f"{hook}&{urlencode({'ref': commit})}"


def request_deploy(address):
    try:
        urlopen(Request(address, method="POST"), timeout=60).close()
    except HTTPError as error:
        raise SystemExit(f"Render refused the deploy hook ({error.code}).") from None
    except OSError as error:
        raise SystemExit(f"Render could not be reached ({type(error).__name__}).") from None


def live_commit(api):
    """The commit the API is running, or None while it starts."""
    try:
        with urlopen(Request(f"{api}/health/ready", headers={"User-Agent": "movie-night-publish"}), timeout=60) as response:
            answer = json.load(response)
        return answer.get("commit") if answer["ready"] is True else None
    except (OSError, ValueError, KeyError):
        return None


def same_api(live, commit):
    """Whether nothing in backend/ changed between the live commit and this one."""
    if not live:
        return False
    return subprocess.run(["git", "diff", "--quiet", live, commit, "--", "backend"], capture_output=True).returncode == 0


def wait_for(commit, read, seconds=WAIT_SECONDS, pause=15):
    end = time.monotonic() + seconds
    while read() != commit:
        if time.monotonic() >= end:
            return False
        time.sleep(pause)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", required=True)
    parser.add_argument("--commit", required=True)
    args = parser.parse_args()
    wait_for(True, lambda: live_commit(args.api) is not None, seconds=180)  # It may be asleep.
    if same_api(live_commit(args.api), args.commit):
        print("The API has not changed, so it stays as it is.")
        return
    request_deploy(hook_address(os.getenv("RENDER_DEPLOY_HOOK", ""), args.commit))
    if not wait_for(args.commit, lambda: live_commit(args.api)):
        raise SystemExit("The API did not start on this commit. See the service's events on Render.")
    print(f"The API is live at {args.commit[:7]}.")


if __name__ == "__main__":
    main()
