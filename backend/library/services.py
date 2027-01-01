"""The library's rules. Views call these functions; no rule lives in a view.

Every function that changes a book's copies first locks that book's row with
select_for_update(). If two people press "Borrow" on the last copy at the same moment, the
second one waits for the first to finish, and then sees that no copy is left.
"""

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from . import emails
from .models import Book, Loan, QueueEntry

Status = QueueEntry.Status


class RuleBroken(Exception):
    """A library rule said no. The message is safe to show to the user."""


def free_copies(book):
    """Copies nobody has and nobody has on hold."""
    out = book.loans.filter(returned_on__isnull=True).count()
    held = book.queue.filter(status=Status.READY).count()
    return max(0, book.total_copies - out - held)


@transaction.atomic
def borrow(user, book_id):
    book = Book.objects.select_for_update().get(pk=book_id)
    _refresh_holds(book)

    active = user.loans.filter(returned_on__isnull=True)
    if active.filter(book=book).exists():
        raise RuleBroken("You already have this book.")
    if active.count() >= settings.MAX_ACTIVE_LOANS:
        raise RuleBroken(
            f"You can have {settings.MAX_ACTIVE_LOANS} books at a time. Return one first."
        )

    hold = book.queue.filter(user=user, status=Status.READY).first()
    if hold is None and free_copies(book) == 0:
        raise RuleBroken("No copy is free right now. Join the queue instead.")

    book.queue.filter(user=user, status__in=[Status.READY, Status.WAITING]).update(
        status=Status.DONE
    )
    today = timezone.localdate()
    return Loan.objects.create(
        book=book,
        user=user,
        borrowed_on=today,
        due_on=today + timedelta(days=settings.LOAN_DAYS),
    )


@transaction.atomic
def join_queue(user, book_id):
    book = Book.objects.select_for_update().get(pk=book_id)
    _refresh_holds(book)

    if user.loans.filter(book=book, returned_on__isnull=True).exists():
        raise RuleBroken("You already have this book.")
    if book.queue.filter(user=user, status__in=[Status.WAITING, Status.READY]).exists():
        raise RuleBroken("You are already in this queue.")
    if free_copies(book) > 0:
        raise RuleBroken("A copy is free. You can borrow it now.")
    return QueueEntry.objects.create(book=book, user=user)


@transaction.atomic
def leave_queue(user, entry_id):
    entry = QueueEntry.objects.select_related("book").get(pk=entry_id, user=user)
    book = Book.objects.select_for_update().get(pk=entry.book_id)
    QueueEntry.objects.filter(
        pk=entry.pk, status__in=[Status.WAITING, Status.READY]
    ).update(status=Status.LEFT, hold_until=None)
    _give_free_copies_to_queue(book)


@transaction.atomic
def return_loan(loan_id):
    book_id = Loan.objects.values_list("book_id", flat=True).get(pk=loan_id)
    book = Book.objects.select_for_update().get(pk=book_id)
    loan = Loan.objects.select_for_update().get(pk=loan_id)
    if loan.returned_on:
        raise RuleBroken("This book was already returned.")

    today = timezone.localdate()
    loan.fee_paise = loan.fee_so_far(today)  # work it out before returned_on is set
    loan.returned_on = today
    loan.save(update_fields=["fee_paise", "returned_on"])
    _refresh_holds(book)
    return loan


@transaction.atomic
def copies_changed(book_id):
    """After a librarian adds copies, people in the queue may get one."""
    _refresh_holds(Book.objects.select_for_update().get(pk=book_id))


def _refresh_holds(book):
    """Cancel holds nobody collected in time, then offer free copies to the next people."""
    book.queue.filter(status=Status.READY, hold_until__lt=timezone.localdate()).update(
        status=Status.LEFT
    )
    _give_free_copies_to_queue(book)


def _give_free_copies_to_queue(book):
    free = free_copies(book)
    if free == 0:
        return
    hold_until = timezone.localdate() + timedelta(days=settings.HOLD_DAYS)
    for entry in book.queue.filter(status=Status.WAITING).select_related("user")[:free]:
        entry.status = Status.READY
        entry.hold_until = hold_until
        entry.save(update_fields=["status", "hold_until"])
        # Send only after the database has really saved the change.
        transaction.on_commit(lambda e=entry: emails.copy_is_ready(e))
