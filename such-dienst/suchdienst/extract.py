"""Der reine Text einer Seite, ohne Menüs und Werbung (trafilatura)."""

import trafilatura

MAX_TEXT = 40_000


def page_text(body, content_type, url):
    """→ (Titel, Text). Beides kann leer sein."""
    if content_type.lower().startswith("text/plain"):
        return "", body.decode("utf-8", "replace").strip()[:MAX_TEXT]
    text = trafilatura.extract(body, url=url, include_comments=False, include_tables=True) or ""
    meta = trafilatura.extract_metadata(body)
    title = (meta.title if meta else "") or ""
    return " ".join(title.split())[:200], text.strip()[:MAX_TEXT]
