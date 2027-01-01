"""Free ebooks from Project Gutenberg, through the Gutendex API. It needs no API key.

If Gutendex is slow or down, a short saved list is used and the answer says so, so the page
still works and never pretends.
"""

import logging

import httpx
from django.core.cache import cache

logger = logging.getLogger(__name__)
URL = "https://gutendex.com/books/"
TIMEOUT_SECONDS = 6
CACHE_SECONDS = 60 * 60

_SAVED = [
    (1342, "Pride and Prejudice", "Jane Austen"),
    (84, "Frankenstein", "Mary Shelley"),
    (11, "Alice's Adventures in Wonderland", "Lewis Carroll"),
    (1661, "The Adventures of Sherlock Holmes", "Arthur Conan Doyle"),
    (345, "Dracula", "Bram Stoker"),
    (2701, "Moby Dick", "Herman Melville"),
    (174, "The Picture of Dorian Gray", "Oscar Wilde"),
    (98, "A Tale of Two Cities", "Charles Dickens"),
    (36, "The War of the Worlds", "H. G. Wells"),
    (35, "The Time Machine", "H. G. Wells"),
    (120, "Treasure Island", "Robert Louis Stevenson"),
    (7164, "Gitanjali", "Rabindranath Tagore"),
]


def search(text):
    text = text.strip()[:80]
    key = "ebooks:" + text.lower().encode().hex()
    found = cache.get(key)
    if found is None:
        try:
            reply = httpx.get(
                URL,
                params={"search": text, "languages": "en"} if text else {"languages": "en"},
                timeout=TIMEOUT_SECONDS,
                follow_redirects=True,
            )
            reply.raise_for_status()
            found = [_from_gutendex(b) for b in reply.json()["results"][:24]]
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as problem:
            logger.warning("gutendex did not answer: %s", type(problem).__name__)
            return {"source": "saved", "results": _saved(text)}
        cache.set(key, found, CACHE_SECONDS)
    return {"source": "gutenberg", "results": found}


def _from_gutendex(book):
    formats = book.get("formats", {})
    authors = book.get("authors") or [{}]
    return {
        "id": book["id"],
        "title": book["title"],
        "author": _first_last(authors[0].get("name", "Unknown author")),
        "cover": formats.get("image/jpeg"),
        "read_url": f"https://www.gutenberg.org/ebooks/{int(book['id'])}",
    }


def _saved(text):
    words = text.lower()
    return [
        {
            "id": number, "title": title, "author": author, "cover": None,
            "read_url": f"https://www.gutenberg.org/ebooks/{number}",
        }
        for number, title, author in _SAVED
        if words in title.lower() or words in author.lower()
    ]


def _first_last(name):
    """Gutenberg writes 'Austen, Jane'. Readers expect 'Jane Austen'."""
    last, comma, first = name.partition(", ")
    return f"{first} {last}" if comma else name
