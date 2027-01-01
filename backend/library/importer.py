"""Loads a library's own book list from a CSV file, which Excel and Google Sheets can both save."""

import csv
import io

from django.db import transaction

from . import isbn, services
from .models import Book

MAX_LETTERS = 2_000_000
MAX_ROWS = 5000
# Different libraries name their columns differently. The first word is ours.
COLUMNS = {
    "title": ("title", "book", "book title", "book name", "name"),
    "author": ("author", "authors", "writer"),
    "genre": ("genre", "kind", "category", "subject"),
    "year": ("year", "published"),
    "copies": ("copies", "total copies", "quantity", "qty", "count"),
    "description": ("description", "about"),
    "isbn": ("isbn", "isbn13", "isbn 13", "isbn-13", "isbn10"),
}


class BadFile(Exception):
    """The whole file cannot be used. The message is written for the librarian."""


@transaction.atomic
def import_books(library, text):
    """Add new books, and update the copies of books already listed. Bad rows are reported."""
    rows = _rows(text)
    known = {_key(b.title, b.author): b for b in library.books.select_for_update()}
    added, updated, problems = {}, 0, []
    for line, row in enumerate(rows, 2):  # row 1 is the headings
        try:
            book = _read(row)
        except ValueError as problem:
            problems.append({"row": line, "why": str(problem)})
            continue
        key = _key(book["title"], book["author"])
        if key in known:
            if known[key].total_copies != book["total_copies"]:
                Book.objects.filter(pk=known[key].pk).update(total_copies=book["total_copies"])
                services.copies_changed(known[key].pk)
                updated += 1
        elif key in added:  # the same book on two rows: add the copies together
            added[key].total_copies += book["total_copies"]
        else:
            added[key] = Book(library=library, **book)
    Book.objects.bulk_create(added.values(), batch_size=500)
    return {"added": len(added), "updated": updated, "problems": problems[:20], "skipped": len(problems)}


def _rows(text):
    if len(text) > MAX_LETTERS:
        raise BadFile("This file is too big. Split it into smaller files.")
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    headings = {(h or "").strip().lower(): h for h in reader.fieldnames or []}
    found = {
        ours: next((headings[name] for name in names if name in headings), None)
        for ours, names in COLUMNS.items()
    }
    if not found["title"] or not found["author"]:
        raise BadFile("The first row needs the column names, with at least Title and Author.")
    try:
        rows = [
            {ours: (row.get(theirs) or "").strip() if theirs else "" for ours, theirs in found.items()}
            for row in reader
        ]
    except csv.Error as problem:
        raise BadFile("This is not a CSV file. In Excel, choose Save As, then CSV.") from problem
    if len(rows) > MAX_ROWS:
        raise BadFile(f"Load up to {MAX_ROWS} books at a time.")
    return rows


def _read(row):
    if not row["title"] or not row["author"]:
        raise ValueError("The title or the author is missing.")
    if len(row["title"]) > 200 or len(row["author"]) > 120:
        raise ValueError("The title or the author is too long.")
    return {
        "title": row["title"],
        "author": row["author"],
        "genre": row["genre"][:40] or "General",
        "year": _number(row["year"], "year", 1, 2100) if row["year"] else None,
        "total_copies": _number(row["copies"], "number of copies", 1, 999) if row["copies"] else 1,
        "description": row["description"][:2000],
        # Excel often ruins long numbers. A missing cover is better than a refused book.
        "isbn": isbn.clean(row["isbn"]),
    }


def _number(text, what, low, high):
    if not text.isascii() or not text.isdigit() or not low <= int(text) <= high:
        raise ValueError(f"The {what} should be a number from {low} to {high}.")
    return int(text)


def _key(title, author):
    return " ".join(title.lower().split()), " ".join(author.lower().split())
