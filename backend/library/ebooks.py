"""Free ebooks.

Three places, tried in this order, so the reader keeps working:
1. 142 classics stored in library/texts. They open with no internet at all.
2. GITenberg, a copy of Project Gutenberg on GitHub, for about 43,000 more.
3. Project Gutenberg itself, for anything newer.

Searching the whole collection uses the Gutendex API. None of these needs an API key.
"""

import gzip
import hashlib
import json
import logging
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

import httpx
from django.core.cache import cache, caches

from . import booktext

logger = logging.getLogger(__name__)
TEXTS = Path(__file__).resolve().parent / "texts"
GUTENDEX = "https://gutendex.com/books/"
MIRROR = "https://raw.githubusercontent.com/GITenberg/{repo}/master/{file}"
TIMEOUT_SECONDS = 8
CACHE_SECONDS = 60 * 60
MAX_TEXT_BYTES = 12_000_000
PARSER_VERSION = 2  # raise this when booktext.py changes, so saved books are split again
HEADERS = {"User-Agent": "Viva-eLib/1.0 (student library project)"}

# What a reader sees, and the word Gutendex looks for in a book's subjects.
TOPICS = {
    "From India": "india",
    "Detective stories": "detective",
    "Adventure": "adventure",
    "Science fiction": "science fiction",
    "Ghosts and horror": "horror",
    "Children’s classics": "children",
    "Love and society": "love stories",
    "Plays and poems": "poetry",
    "Big ideas": "philosophy",
}


class NotAvailable(Exception):
    """The text could not be loaded. The message is written for the reader."""


def _cover(number):
    """Project Gutenberg's own cover picture. The browser loads it, and falls back to a drawn one."""
    return f"https://www.gutenberg.org/cache/epub/{number}/pg{number}.cover.medium.jpg"


@lru_cache
def built_in():
    books = json.loads((TEXTS / "index.json").read_text(encoding="utf-8"))
    return {b["id"]: {**b, "cover": _cover(b["id"]), "built_in": True} for b in books}


@lru_cache
def _mirror():
    with gzip.open(TEXTS / "mirror.tsv.gz", "rt", encoding="utf-8") as lines:
        rows = (line.rstrip("\n").split("\t") for line in lines)
        return {int(number): (repo, file) for number, repo, file in rows}


# --- Finding books ----------------------------------------------------------


def shelves():
    """The built-in books, grouped for browsing."""
    groups = {name: [] for name in TOPICS}
    for book in built_in().values():
        groups[book["shelf"]].append(book)
    return [{"name": name, "books": books} for name, books in groups.items()]


def search(text="", topic="", page=1):
    text, topic = text.strip()[:80], topic if topic in TOPICS else ""
    params = {"languages": "en", "page": page}
    if text:
        params["search"] = text
    if topic:
        params["topic"] = TOPICS[topic]
    key = "ebooks:" + hashlib.sha256(json.dumps(params, sort_keys=True).encode()).hexdigest()
    found = cache.get(key)
    if found is None:
        try:
            reply = httpx.get(
                GUTENDEX, params=params, timeout=TIMEOUT_SECONDS, follow_redirects=True, headers=HEADERS
            )
            reply.raise_for_status()
            data = reply.json()
            found = {
                "source": "gutenberg",
                "count": data.get("count"),
                "more": bool(data.get("next")),
                "results": [_from_gutendex(b) for b in data["results"]],
            }
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as problem:
            logger.warning("gutendex did not answer: %s", type(problem).__name__)
            return _search_built_in(text, topic)
        cache.set(key, found, CACHE_SECONDS)
    return found


def _search_built_in(text, topic):
    words = text.lower()
    results = [
        b
        for b in built_in().values()
        if (not topic or b["shelf"] == topic)
        and (words in b["title"].lower() or words in b["author"].lower())
    ]
    return {"source": "built_in", "count": len(results), "more": False, "results": results}


def _from_gutendex(book):
    formats = book.get("formats") or {}
    authors = book.get("authors") or [{}]
    return {
        "id": int(book["id"]),
        "title": book["title"],
        "author": _first_last(authors[0].get("name", "Unknown author")),
        "cover": formats.get("image/jpeg"),
        "built_in": int(book["id"]) in built_in(),
    }


def _first_last(name):
    """Gutenberg writes 'Austen, Jane'. Readers expect 'Jane Austen'."""
    last, comma, first = name.partition(", ")
    return f"{first} {last}" if comma else name


# --- Opening one book -------------------------------------------------------


def open_book(number):
    """-> {id, title, author, cover, built_in, chapters}. Split once, then kept on disk."""
    saved, key = caches["texts"], f"book:{PARSER_VERSION}:{number}"
    book = saved.get(key)
    if book is None:
        about, text = _load(number)
        book = {**about, "chapters": booktext.parse(text)}
        if not any(c["words"] for c in book["chapters"]):
            raise NotAvailable("This book has no readable text. Try another edition.")
        saved.set(key, book, None)
    return book


def _load(number):
    if number in built_in():
        with gzip.open(TEXTS / f"{number}.txt.gz", "rt", encoding="utf-8") as file:
            return built_in()[number], file.read()
    if number in _mirror():
        repo, file = _mirror()[number]
        text = _download(MIRROR.format(repo=repo, file=file))
        if text:
            return _about(number, text), text
    return _from_gutenberg(number)


def _from_gutenberg(number):
    try:
        reply = httpx.get(f"{GUTENDEX}{number}", timeout=TIMEOUT_SECONDS, follow_redirects=True, headers=HEADERS)
        reply.raise_for_status()
        book = reply.json()
        links = [url for kind, url in book["formats"].items() if kind.startswith("text/plain")]
    except (httpx.HTTPError, ValueError, KeyError, AttributeError) as problem:
        logger.warning("could not look up ebook %s: %s", number, type(problem).__name__)
        raise NotAvailable("This book did not load. Check the internet connection and try again.") from problem
    text = _download(links[0]) if links else None
    if not text:
        raise NotAvailable("This book has no plain text to read here. Try another edition.")
    return _from_gutendex(book), text


def _download(url):
    """Only from the two sites we trust, and never a file too big to be a book."""
    host = urlparse(url).hostname or ""
    if not (host == "raw.githubusercontent.com" or host.endswith("gutenberg.org")):
        return None
    try:
        reply = httpx.get(url, timeout=30, follow_redirects=True, headers=HEADERS)
        reply.raise_for_status()
    except httpx.HTTPError as problem:
        logger.warning("could not download an ebook: %s", type(problem).__name__)
        return None
    if len(reply.content) > MAX_TEXT_BYTES:
        return None
    try:
        return reply.content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return reply.content.decode("cp1252", errors="replace")


def _about(number, text):
    """Every Gutenberg file starts with its title and author."""
    top = text[:6000]
    title = re.search(r"^Title:\s*(.+)$", top, re.MULTILINE)
    author = re.search(r"^Author:\s*(.+)$", top, re.MULTILINE)
    return {
        "id": number,
        "title": title[1].strip() if title else f"Book {number}",
        "author": author[1].strip() if author else "Unknown author",
        "cover": _cover(number),
        "built_in": False,
    }
