"""Sourced film facts (credits, story, production) kept in provider metadata.

Structured facts come from Wikidata (CC0). Story text comes from English
Wikipedia (CC BY-SA 4.0) and always travels with its article link.
"""
import re

TEXT_LISTS = ("producers", "composers", "cinematographers", "editors", "based_on",
              "filming_locations", "set_in", "subjects", "countries", "languages", "awards")
SUMMARY_LIMIT, PLOT_LIMIT = 1600, 3200
PLOT_HEADINGS = {"plot", "plot summary", "synopsis", "story", "premise", "summary", "content"}


def film_facts(metadata) -> dict:
    """Read stored facts defensively: malformed values are dropped, never shown."""
    raw = metadata.get("film_facts") if isinstance(metadata, dict) else None
    raw = raw if isinstance(raw, dict) else {}
    facts = {key: [item for item in raw.get(key, []) if isinstance(item, str) and item]
             if isinstance(raw.get(key), list) else [] for key in TEXT_LISTS}
    facts["cast_roles"] = [
        {"name": row["name"], "character": row.get("character") if isinstance(row.get("character"), str) else None}
        for row in (raw.get("cast_roles") if isinstance(raw.get("cast_roles"), list) else [])
        if isinstance(row, dict) and isinstance(row.get("name"), str) and row["name"]]
    for key in ("summary", "plot", "article_url", "wikidata_url", "description", "official_website"):
        facts[key] = raw.get(key) if isinstance(raw.get(key), str) and raw[key] else None
    for key in ("article_url", "wikidata_url", "official_website"):
        if facts[key] and not facts[key].startswith(("https://", "http://")):
            facts[key] = None
    for key in ("budget_usd", "box_office_usd", "nominations"):
        value = raw.get(key)
        facts[key] = value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else None
    return facts


def shorten(text: str, limit: int) -> str:
    """Cut at the last whole sentence that fits, so excerpts never stop mid-thought."""
    if len(text) <= limit:
        return text
    cut = text[:limit]
    ends = [match.end() for match in re.finditer(r'[.!?]["”’)]?(?=\s)', cut)]
    if ends and ends[-1] > limit // 3:
        return cut[:ends[-1]].strip()
    return cut.rsplit(" ", 1)[0].rstrip(",;:") + "…"


def split_article(extract: str) -> tuple[str | None, str | None]:
    """Return (introduction, plot) from a plain-text article with == headings ==."""
    parts = re.split(r"^(={2,6})\s*(.+?)\s*\1\s*$", extract, flags=re.M)
    summary = _tidy(parts[0], SUMMARY_LIMIT)
    plot = None
    for index in range(1, len(parts) - 2, 3):
        level, heading, body = parts[index], parts[index + 1], parts[index + 2]
        if len(level) == 2 and heading.casefold() in PLOT_HEADINGS:
            plot = _tidy(body, PLOT_LIMIT)
            break
    return summary, plot


def _tidy(text: str, limit: int) -> str | None:
    paragraphs = [" ".join(line.split()) for line in text.splitlines()]
    cleaned = "\n\n".join(line for line in paragraphs if line)
    cleaned = re.sub(r"\(\s*[;,]?\s*\)", "", cleaned)
    cleaned = re.sub(r" +([,.;])", r"\1", re.sub(r" {2,}", " ", cleaned))
    return shorten(cleaned, limit) or None
