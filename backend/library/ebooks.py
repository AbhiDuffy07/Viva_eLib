"""Free ebooks.

Three places, tried in this order, so the reader keeps working:
1. 142 classics stored in library/texts. They open with no internet at all.
2. GITenberg, a copy of Project Gutenberg on GitHub, for about 43,000 more.
3. Project Gutenberg itself, for anything newer.

Searching uses Project Gutenberg's own list, in catalogue.py. Nothing here needs an API key.
"""

import gzip
import json
import logging
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

import httpx
from django.core.cache import caches

from . import booktext, catalogue

logger = logging.getLogger(__name__)
TEXTS = Path(__file__).resolve().parent / "texts"
GUTENBERG = "https://www.gutenberg.org/cache/epub/{number}/pg{number}.txt"
MIRROR = "https://raw.githubusercontent.com/GITenberg/{repo}/master/{file}"
PAGE_SIZE = 24
MAX_TEXT_BYTES = 12_000_000
PARSER_VERSION = 3  # raise this when booktext.py changes, so saved books are split again
HEADERS = {"User-Agent": "Viva-eLib/1.0 (student library project)"}

TOPICS = catalogue.TOPICS


class NotAvailable(Exception):
    """The text could not be loaded. The message is written for the reader."""


def _cover(number):
    """Project Gutenberg's own cover picture. The browser loads it, and falls back to a drawn one."""
    return f"https://www.gutenberg.org/cache/epub/{number}/pg{number}.cover.medium.jpg"


@lru_cache
def built_in():
    books = json.loads((TEXTS / "index.json").read_text(encoding="utf-8"))
    # Project Gutenberg has no scan of some old covers, only a computer pattern. Those keep our drawn one.
    return {
        b["id"]: {**b, "cover": None if b.pop("drawn_cover", False) else _cover(b["id"]), "built_in": True}
        for b in books
    }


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
    """The stored classics first, then the rest of Project Gutenberg."""
    shelf = {n for n, b in built_in().items() if not topic or b["shelf"] == topic}
    found = catalogue.find(text.strip()[:80], topic, shelf)
    found.sort(key=lambda e: e.id not in shelf)
    start = (page - 1) * PAGE_SIZE
    return {
        "count": len(found),
        "more": len(found) > start + PAGE_SIZE,
        "results": [_describe(e) for e in found[start : start + PAGE_SIZE]],
    }


def _describe(entry):
    return built_in().get(entry.id) or {
        "id": entry.id,
        "title": entry.title,
        "author": entry.author,
        "cover": _cover(entry.id),
        "built_in": False,
    }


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
    entry = catalogue.get(number)
    if not entry:
        raise NotAvailable("There is no book with this number.")
    text = None
    if number in _mirror():
        repo, file = _mirror()[number]
        text = _download(MIRROR.format(repo=repo, file=file))
    text = text or _download(GUTENBERG.format(number=number))
    if not text:
        raise NotAvailable("This book did not load. Check the internet connection and try again.")
    return _describe(entry), text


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
