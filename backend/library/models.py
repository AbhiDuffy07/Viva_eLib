"""The four tables: User, Book, Loan and QueueEntry."""

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    class Role(models.TextChoices):
        MEMBER = "member"
        LIBRARIAN = "librarian"
        ADMIN = "admin"

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.MEMBER)


class Book(models.Model):
    title = models.CharField(max_length=200, db_index=True)
    author = models.CharField(max_length=120, db_index=True)
    genre = models.CharField(max_length=40, db_index=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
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
