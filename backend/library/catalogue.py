"""Project Gutenberg's own list of books, kept in one small file, so a search needs no internet.

Project Gutenberg asks programs to use this file instead of searching its website. The file is
sorted with the most read books first. Its catalogue data is in the public domain.
"""

import gzip
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

FILE = Path(__file__).resolve().parent / "texts" / "catalogue.tsv.gz"
# The letters are how each kind is marked in the file.
TOPICS = {
    "From India": "i",
    "Detective stories": "d",
    "Adventure": "a",
    "Science fiction": "s",
    "Ghosts and horror": "h",
    "Children’s classics": "c",
    "Love and society": "l",
    "Plays and poems": "p",
    "Big ideas": "b",
}


class Entry(NamedTuple):
    id: int
    title: str
    author: str
    language: str
    topics: str
    plain: str  # title and author in plain small letters, for searching


@lru_cache
def entries():
    with gzip.open(FILE, "rt", encoding="utf-8") as lines:
        rows = (line.rstrip("\n").split("\t") for line in lines)
        return [Entry(int(n), t, a, lang, kinds, _plain(f"{t} {a}")) for n, t, a, lang, kinds in rows]


@lru_cache
def _numbers():
    return {entry.id: entry for entry in entries()}


def get(number):
    return _numbers().get(number)


def find(text="", topic="", always=()):
    """Every book that has all the words, with the numbers in `always` counted in the topic too.

    Titles that start with the words come first.
    """
    words, letter = _plain(text).split(), TOPICS.get(topic, "")
    found = [
        e
        for e in entries()
        if (letter in e.topics or e.id in always)
        and all(word in e.plain for word in words)
        and (words or e.language == "en")  # browsing shows English, a search shows every language
    ]
    if words:
        start = " ".join(words)
        found.sort(key=lambda e: not re.sub(r"^(the|a|an) ", "", e.plain).startswith(start))
    return found


def _plain(text):
    """'Emily Brontë' -> 'emily bronte', so people can type it without the dots."""
    letters = unicodedata.normalize("NFKD", text.lower())
    return " ".join(re.findall(r"\w+", "".join(c for c in letters if not unicodedata.combining(c))))
