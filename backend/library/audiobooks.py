"""Free audiobooks from LibriVox: real people reading older books aloud. No API key needed.

LibriVox keeps the list. The sound files play straight from the Internet Archive.
"""

import hashlib
import logging
import re
from urllib.parse import urlparse

import httpx
from django.core.cache import cache

logger = logging.getLogger(__name__)
URL = "https://librivox.org/api/feed/audiobooks"
TIMEOUT_SECONDS = 12
CACHE_SECONDS = 6 * 60 * 60
PAGE_SIZE = 24
TRUSTED = ("archive.org", "librivox.org")
HEADERS = {"User-Agent": "Viva-eLib/1.0 (student library project)"}


class NotAvailable(Exception):
    """LibriVox did not answer."""


def search(text="", page=1):
    text = text.strip()[:80]
    page_of = {"limit": PAGE_SIZE, "offset": (page - 1) * PAGE_SIZE}
    if not text:
        found = _ask(**page_of)
    else:
        by_title = _ask(title=f"^{_no_article(text)}", **page_of)
        by_author = _ask(author=text.split()[-1], **page_of)
        found = list({b["id"]: b for b in by_title + by_author}.values())
    return {"results": [_summary(b) for b in found], "more": len(found) >= PAGE_SIZE}


def open_audiobook(number):
    """One audiobook with its chapters, or None if there is no such recording."""
    found = _ask(id=number, extended=1)
    return {**_summary(found[0]), "sections": _sections(found[0])} if found else None


def recordings_of(ebook):
    """Recordings of one ebook. LibriVox notes which Gutenberg book was read, so the match is exact."""
    found = _ask(title=f"^{_no_article(ebook['title'])}", limit=12)
    same = [b for b in found if re.search(rf"/{ebook['id']}$", b.get("url_text_source") or "")]
    return [_summary(b) for b in same or found][:3]


def _ask(**params):
    key = "audio:" + hashlib.sha256(repr(sorted(params.items())).encode()).hexdigest()
    books = cache.get(key)
    if books is None:
        try:
            reply = httpx.get(
                URL,
                params={**params, "format": "json", "coverart": 1},
                timeout=TIMEOUT_SECONDS,
                follow_redirects=True,
                headers=HEADERS,
            )
            if reply.status_code == 404:  # LibriVox says "not found" for an empty search
                books = []
            else:
                reply.raise_for_status()
                books = reply.json().get("books") or []
                books = list(books.values()) if isinstance(books, dict) else books
        except (httpx.HTTPError, ValueError, AttributeError) as problem:
            logger.warning("librivox did not answer: %s", type(problem).__name__)
            raise NotAvailable from problem
        cache.set(key, books, CACHE_SECONDS)
    return books


def _summary(book):
    author = (book.get("authors") or [{}])[0]
    name = f"{author.get('first_name') or ''} {author.get('last_name') or ''}".strip()
    return {
        "id": int(book["id"]),
        "title": book["title"],
        "author": name or "Unknown author",
        "language": book.get("language") or "",
        "seconds": _whole(book.get("totaltimesecs")),
        "chapters": _whole(book.get("num_sections")),
        "cover": _safe(book.get("coverart_jpg")),
    }


def _sections(book):
    sections = book.get("sections") or []
    sections = sections.values() if isinstance(sections, dict) else sections
    return [
        {
            "title": s.get("title") or f"Chapter {n}",
            "seconds": _whole(s.get("playtime")),
            "reader": ((s.get("readers") or [{}])[0] or {}).get("display_name") or "",
            "url": _safe(s.get("listen_url")),
        }
        for n, s in enumerate(sections, 1)
        if _safe(s.get("listen_url"))
    ]


def _safe(url):
    """Sound and pictures may only come from LibriVox or the Internet Archive, over https."""
    host = urlparse(url or "").hostname or ""
    if not any(host == site or host.endswith("." + site) for site in TRUSTED):
        return None
    return re.sub(r"^http:", "https:", url)


def _no_article(title):
    """LibriVox files 'The Time Machine' under 'Time Machine'."""
    return re.sub(r"^(the|a|an)\s+", "", title.replace("’", "'"), flags=re.IGNORECASE)


def _whole(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0
