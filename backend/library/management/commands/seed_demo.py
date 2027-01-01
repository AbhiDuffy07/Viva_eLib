"""Fills an empty database with sample books, four kinds of account and some past loans."""

from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from library.models import Book, Loan, QueueEntry, User

PASSWORD = "reading-room-7"  # sample accounts on your own machine only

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
]
PEOPLE = [
    ("admin", "Anand", "admin"),
    ("librarian", "Leela", "librarian"),
    ("asha", "Asha", "member"),
    ("ravi", "Ravi", "member"),
    ("meera", "Meera", "member"),
    ("kabir", "Kabir", "member"),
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
    ("Clean Code", "ravi", 9, 3), ("1984", "asha", 7, 4),
    ("Dune", "meera", 6, 3), ("Introduction to Algorithms", "asha", 6, 4),
    ("Wings of Fire", "kabir", 5, 2), ("Introduction to Algorithms", "kabir", 4, 2),
    ("A Brief History of Time", "ravi", 3, 1), ("Malgudi Days", "meera", 1, 1),
]


class Command(BaseCommand):
    help = "Add sample books, accounts and loans to an empty database."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Sample accounts have a known password, so this needs DEBUG=1.")
        if Book.objects.exists() or User.objects.exists():
            raise CommandError("The database already has data. Nothing was changed.")

        Book.objects.bulk_create(
            Book(title=t, author=a, genre=g, year=y, total_copies=c, description=d)
            for t, a, g, y, c, d in BOOKS
        )
        for username, name, role in PEOPLE:
            User.objects.create_user(
                username, f"{username}@example.com", PASSWORD, first_name=name, role=role
            )
        books = {b.title: b for b in Book.objects.all()}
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
            f"Added {len(BOOKS)} books. Sign in as admin, librarian or asha. "
            f"Password for all: {PASSWORD}"
        )
