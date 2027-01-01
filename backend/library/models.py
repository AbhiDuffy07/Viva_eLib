"""The tables.

There are two separate halves. Library, Membership, Book, Loan and QueueEntry keep track of
printed books in real buildings: one app serves many libraries, and every book belongs to exactly
one of them. Place and Mark are for reading free ebooks and listening to audiobooks.
"""

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class Library(models.Model):
    """A real building with real shelves."""

    name = models.CharField(max_length=120)
    city = models.CharField(max_length=60, db_index=True)
    address = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["name", "city"], name="one_name_per_city")
        ]

    def __str__(self):
        return self.name


class User(AbstractUser):
    class Role(models.TextChoices):
        MEMBER = "member"
        LIBRARIAN = "librarian"
        ADMIN = "admin"

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.MEMBER)
    # Where a librarian or admin works. Empty for members, who can join any library.
    library = models.ForeignKey(
        Library, on_delete=models.PROTECT, null=True, blank=True, related_name="staff"
    )


class Membership(models.Model):
    """A library card. It replaces the paper form at the counter."""

    library = models.ForeignKey(Library, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cards"
    )
    joined_on = models.DateField(default=timezone.localdate)

    class Meta:
        ordering = ["library__name"]
        constraints = [
            models.UniqueConstraint(fields=["library", "user"], name="one_card_per_library")
        ]

    @property
    def number(self):
        """RCL-00042: the library's initials, then a number nobody else has."""
        initials = "".join(word[0] for word in self.library.name.split() if word[0].isalnum())
        return f"{initials[:4].upper()}-{self.pk:05d}"


class Book(models.Model):
    library = models.ForeignKey(Library, on_delete=models.CASCADE, related_name="books")
    title = models.CharField(max_length=200, db_index=True)
    author = models.CharField(max_length=120, db_index=True)
    genre = models.CharField(max_length=40, db_index=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
    isbn = models.CharField(max_length=13, blank=True)  # finds the cover picture
    total_copies = models.PositiveSmallIntegerField(default=1, validators=[MinValueValidator(1)])

    class Meta:
        ordering = ["title"]

    def __str__(self):
        return self.title


class Loan(models.Model):
    """One copy of a book with one person. returned_on is empty while they still have it."""

    book = models.ForeignKey(Book, on_delete=models.PROTECT, related_name="loans")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="loans"
    )
    borrowed_on = models.DateField()
    due_on = models.DateField(db_index=True)
    returned_on = models.DateField(null=True, blank=True, db_index=True)
    fee_paise = models.PositiveIntegerField(default=0)  # fixed on the day of return

    class Meta:
        ordering = ["-borrowed_on", "-id"]

    def fee_so_far(self, today=None):
        """The late fee in paise: final if returned, otherwise what it would be today."""
        if self.returned_on:
            return self.fee_paise
        today = today or timezone.localdate()
        days_late = max(0, (today - self.due_on).days)
        return days_late * settings.LATE_FEE_PAISE_PER_DAY


class QueueEntry(models.Model):
    """One person waiting for one book. First come, first served."""

    class Status(models.TextChoices):
        WAITING = "waiting"
        READY = "ready"  # a copy is kept aside until hold_until
        DONE = "done"  # borrowed it
        LEFT = "left"  # left the queue, or the hold ran out

    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="queue")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="queue"
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.WAITING)
    hold_until = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["id"]  # the id grows with time, so this is the order people joined in
        indexes = [models.Index(fields=["book", "status"])]


class Place(models.Model):
    """Where someone stopped in an ebook or an audiobook, so any device can carry on from there."""

    class Kind(models.TextChoices):
        READ = "read"
        LISTEN = "listen"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="places"
    )
    kind = models.CharField(max_length=6, choices=Kind.choices)
    item_id = models.PositiveIntegerField()  # the ebook's or the audiobook's own number
    title = models.CharField(max_length=300)
    author = models.CharField(max_length=200)
    cover = models.URLField(max_length=500, null=True, blank=True)
    part = models.PositiveIntegerField(default=0)  # which chapter, counting from 0
    position = models.FloatField(default=0)  # the paragraph when reading, the second when listening
    percent = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "kind", "item_id"], name="one_place_per_item")
        ]


class Mark(models.Model):
    """A bookmark, or a highlight with an optional note."""

    class Kind(models.TextChoices):
        BOOKMARK = "bookmark"
        HIGHLIGHT = "highlight"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="marks"
    )
    kind = models.CharField(max_length=9, choices=Kind.choices)
    ebook_id = models.PositiveIntegerField()
    book_title = models.CharField(max_length=300)
    part = models.PositiveIntegerField()
    paragraph = models.PositiveIntegerField()
    start = models.PositiveIntegerField(default=0)  # letters into the paragraph
    end = models.PositiveIntegerField(default=0)
    quote = models.TextField()
    note = models.CharField(max_length=1000, blank=True)
    made_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["part", "paragraph", "start", "id"]
        indexes = [models.Index(fields=["user", "ebook_id"])]
