"""Fills an empty database with two made-up libraries, their books, staff, readers and loans."""

import os
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from library.models import Book, Library, Loan, Membership, QueueEntry, User

# Everyone can read this one, so it is only for your own computer. Online, set DEMO_PASSWORD.
LOCAL_PASSWORD = "reading-room-7"

BOOKS = [
    # title, author, genre, year, copies, description
    ("Introduction to Algorithms", "Thomas H. Cormen", "Computer science", 2009, 3, "The thick one on every CS shelf: sorting, graphs, dynamic programming and the proofs behind them."),
    ("Clean Code", "Robert C. Martin", "Computer science", 2008, 2, "How to name things, keep functions small and leave code easier to read than you found it."),
    ("Database System Concepts", "Abraham Silberschatz", "Computer science", 2019, 2, "Tables, joins, normal forms, transactions and what happens under a query."),
    ("Operating System Concepts", "Abraham Silberschatz", "Computer science", 2018, 2, "Processes, memory, files and how one machine shares itself between many programs."),
    ("Computer Networks", "Andrew S. Tanenbaum", "Computer science", 2010, 1, "From wires to web pages, one layer at a time."),
    ("Designing Data-Intensive Applications", "Martin Kleppmann", "Computer science", 2017, 1, "Why data systems fail, and the trade-offs in keeping them correct."),
    ("The Pragmatic Programmer", "Andrew Hunt", "Computer science", 1999, 2, "Short, practical habits for people who write software for a living."),
    ("Malgudi Days", "R. K. Narayan", "Fiction", 1943, 2, "Small lives in a small South Indian town, told with warmth and a raised eyebrow."),
    ("The God of Small Things", "Arundhati Roy", "Fiction", 1997, 1, "Twins, a river in Kerala, and a family that broke over one summer."),
    ("The White Tiger", "Aravind Adiga", "Fiction", 2008, 1, "A driver writes letters explaining how he became a businessman."),
    ("Midnight's Children", "Salman Rushdie", "Fiction", 1981, 1, "A boy born at the minute of Independence finds his life tied to the country's."),
    ("The Alchemist", "Paulo Coelho", "Fiction", 1988, 2, "A shepherd follows a dream across the desert."),
    ("1984", "George Orwell", "Fiction", 1949, 2, "A clerk starts a diary in a state that watches everyone."),
    ("To Kill a Mockingbird", "Harper Lee", "Fiction", 1960, 1, "A child watches her father defend a man the town has already judged."),
    ("Foundation", "Isaac Asimov", "Science fiction", 1951, 1, "A mathematician predicts the fall of an empire and plans for what comes after."),
    ("Dune", "Frank Herbert", "Science fiction", 1965, 2, "Sand, spice and a family sent to rule a planet that does not want them."),
    ("The Martian", "Andy Weir", "Science fiction", 2011, 1, "One astronaut, one farm, and a lot of arithmetic."),
    ("Wings of Fire", "A. P. J. Abdul Kalam", "Biography", 1999, 3, "From Rameswaram to rockets, in his own words."),
    ("The Story of My Experiments with Truth", "M. K. Gandhi", "Biography", 1927, 1, "An unusually frank account of a life spent testing ideas on himself."),
    ("Steve Jobs", "Walter Isaacson", "Biography", 2011, 1, "The products, the temper and the years in between."),
    ("India After Gandhi", "Ramachandra Guha", "History", 2007, 1, "How the world's largest democracy held together after 1947."),
    ("Sapiens", "Yuval Noah Harari", "History", 2011, 2, "A fast walk through seventy thousand years of people."),
    ("A Brief History of Time", "Stephen Hawking", "Science", 1988, 2, "Black holes and the beginning of everything, for readers without the maths."),
    ("The Code Book", "Simon Singh", "Science", 1999, 1, "Secret writing from Mary Queen of Scots to quantum keys."),
    ("The Adventures of Sherlock Holmes", "Arthur Conan Doyle", "Classics", 1892, 1, "Twelve cases, one violin and a great deal of tobacco."),
    ("Gitanjali", "Rabindranath Tagore", "Classics", 1912, 1, "The song offerings that won Asia its first Nobel Prize in Literature."),
    ("Pride and Prejudice", "Jane Austen", "Classics", 1813, 1, "Two people are wrong about each other, and everyone else has an opinion."),
    ("The Jungle Book", "Rudyard Kipling", "Classics", 1894, 1, "A boy raised by wolves learns the law of the jungle."),
    ("The Time Machine", "H. G. Wells", "Classics", 1895, 1, "An inventor visits the year 802,701 and does not like what he finds."),
    ("Dracula", "Bram Stoker", "Classics", 1897, 1, "A solicitor's business trip goes badly."),
]
# One edition of each book, so the site can show its cover.
ISBNS = {
    "Introduction to Algorithms": "9780262033848",
    "Clean Code": "9780132350884",
    "Database System Concepts": "9780078022159",
    "Operating System Concepts": "9781118063330",
    "Computer Networks": "9780132126953",
    "Designing Data-Intensive Applications": "9781449373320",
    "The Pragmatic Programmer": "9780201616224",
    "Malgudi Days": "9780143039655",
    "The God of Small Things": "9780812979657",
    "The White Tiger": "9781416562603",
    "Midnight's Children": "9780812976533",
    "The Alchemist": "9780061122415",
    "1984": "9780451524935",
    "To Kill a Mockingbird": "9780061120084",
    "Foundation": "9780553293357",
    "Dune": "9780441172719",
    "The Martian": "9780553418026",
    "Wings of Fire": "9788173711466",
    "The Story of My Experiments with Truth": "9780807059098",
    "Steve Jobs": "9781451648539",
    "India After Gandhi": "9780060958589",
    "Sapiens": "9780062316097",
    "A Brief History of Time": "9780553380163",
    "The Code Book": "9780385495325",
    "Pride and Prejudice": "9780141439518",
    "Dracula": "9780141439846",
    "The Time Machine": "9780141439976",
    "The Jungle Book": "9780141325293",
    "Gitanjali": "9780684839349",
    "The Adventures of Sherlock Holmes": "9780140439076",
}
LIBRARIES = [
    # Invented names. Most sample books are in the first one.
    ("Riverside College Library", "Bengaluru", "Block B, ground floor"),
    ("Lakeview Public Library", "Mysuru", "Lake Road, next to the bus stand"),
]
AT_LAKEVIEW = {  # title: copies
    "Gitanjali": 2, "Malgudi Days": 3, "The Jungle Book": 2, "Wings of Fire": 2, "Dune": 1,
    "The Martian": 1, "India After Gandhi": 2, "The Alchemist": 1, "Dracula": 1,
}
PEOPLE = [
    # username, name, role, works at, has cards for
    ("admin", "Anand", "admin", 0, [0]),
    ("librarian", "Leela", "librarian", 0, [0]),
    ("lakeview", "Nila", "admin", 1, [1]),
    ("asha", "Asha", "member", None, [0, 1]),
    ("ravi", "Ravi", "member", None, [0]),
    ("meera", "Meera", "member", None, [0]),
    ("kabir", "Kabir", "member", None, [0]),
]
# title, person, borrowed this many days ago, kept for this many days (None = still out)
LOANS = [
    ("Computer Networks", "ravi", 17, None),
    ("The Martian", "meera", 5, None),
    ("Dune", "kabir", 3, None),
    ("Clean Code", "asha", 9, None),
    ("Wings of Fire", "ravi", 2, None),
    ("The Code Book", "asha", 40, 19),
    ("Wings of Fire", "asha", 13, 6), ("Wings of Fire", "meera", 12, 9),
    ("Malgudi Days", "kabir", 11, 5), ("Malgudi Days", "ravi", 8, 4),
    ("Sapiens", "meera", 11, 7), ("Clean Code", "kabir", 10, 6),
    ("The Adventures of Sherlock Holmes", "meera", 6, None),
    ("Clean Code", "ravi", 9, 3), ("1984", "asha", 7, 4),
    ("Dune", "meera", 6, 3), ("Introduction to Algorithms", "asha", 6, 4),
    ("Wings of Fire", "kabir", 5, 2), ("Introduction to Algorithms", "kabir", 4, 2),
    ("A Brief History of Time", "ravi", 3, 1), ("Malgudi Days", "meera", 1, 1),
]


class Command(BaseCommand):
    help = "Add sample books, accounts and loans to an empty database."

    @transaction.atomic
    def handle(self, *args, **options):
        password = os.getenv("DEMO_PASSWORD") or (LOCAL_PASSWORD if settings.DEBUG else None)
        if not password:
            raise CommandError("Set DEMO_PASSWORD, or DEBUG=1 on your own computer.")
        if Book.objects.exists() or User.objects.exists():
            raise CommandError("The database already has data. Nothing was changed.")

        riverside, lakeview = libraries = [
            Library.objects.create(name=n, city=c, address=a) for n, c, a in LIBRARIES
        ]
        for library, copies_of in ((riverside, None), (lakeview, AT_LAKEVIEW)):
            Book.objects.bulk_create(
                Book(
                    library=library, title=t, author=a, genre=g, year=y, description=d,
                    total_copies=copies_of[t] if copies_of else c, isbn=ISBNS.get(t, ""),
                )
                for t, a, g, y, c, d in BOOKS
                if copies_of is None or t in copies_of
            )
        for username, name, role, works_at, cards in PEOPLE:
            user = User.objects.create_user(
                username, f"{username}@example.com", password, first_name=name, role=role,
                library=None if works_at is None else libraries[works_at],
            )
            Membership.objects.bulk_create(Membership(library=libraries[i], user=user) for i in cards)
        books = {b.title: b for b in riverside.books.all()}
        people = {u.username: u for u in User.objects.all()}
        today = timezone.localdate()
        for title, person, ago, kept in LOANS:
            start = today - timedelta(days=ago)
            due = start + timedelta(days=settings.LOAN_DAYS)
            back = start + timedelta(days=kept) if kept is not None else None
            late = max(0, (back - due).days) if back else 0
            Loan.objects.create(
                book=books[title], user=people[person], borrowed_on=start, due_on=due,
                returned_on=back, fee_paise=late * settings.LATE_FEE_PAISE_PER_DAY,
            )
        QueueEntry.objects.create(book=books["The Martian"], user=people["kabir"])
        QueueEntry.objects.create(book=books["The Martian"], user=people["ravi"])
        self.stdout.write(
            "Added 2 sample libraries. Sign in as admin, librarian, asha, or lakeview. "
            + (f"Password for all: {password}" if settings.DEBUG else "")
        )
