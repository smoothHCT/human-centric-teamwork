"""Die Treffer kommen von einer vorhandenen Suche: SearXNG oder Brave."""

import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class SearchFailed(Exception):
    pass


def _json(url, headers):
    try:
        with urlopen(Request(url, headers=headers), timeout=15) as response:
            return json.load(response)
    except (OSError, ValueError) as error:
        raise SearchFailed(f"Die Suchquelle antwortet nicht ({type(error).__name__}).") from None


def _hits(entries, snippet, count):
    seen, out = set(), []
    for entry in entries:
        url = str(entry.get("url", ""))
        if url.startswith(("http://", "https://")) and url not in seen:
            seen.add(url)
            out.append({"title": str(entry.get("title", ""))[:200], "url": url,
                        "snippet": str(entry.get(snippet, ""))[:600]})
    return out[:count]


def searxng(config, query, count):
    url = f"{config.searxng_url}/search?" + urlencode({"q": query, "format": "json", "language": config.language})
    data = _json(url, {"Accept": "application/json"})
    return _hits(data.get("results", []), "content", count)


def brave(config, query, count):
    url = "https://api.search.brave.com/res/v1/web/search?" + urlencode(
        {"q": query, "count": count, "search_lang": config.language})
    data = _json(url, {"Accept": "application/json", "X-Subscription-Token": config.brave_key})
    return _hits(data.get("web", {}).get("results", []), "description", count)


def search(config, query, count):
    return (brave if config.backend == "brave" else searxng)(config, query, count)
