"""The emails the library sends. A mail problem is logged and never breaks a return."""

import logging

from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _send(user, subject, body):
    try:
        send_mail(subject, f"Hi {user.first_name or user.username},\n\n{body}\n\nViva eLib", None, [user.email])
    except OSError:  # covers SMTP and connection errors
        logger.exception("could not send '%s' to user %s", subject, user.pk)


def copy_is_ready(entry):
    _send(
        entry.user,
        f"{entry.book.title} is ready for you",
        f"A copy is kept aside for you until {entry.hold_until:%d %B}. "
        "Borrow it before then, or it goes to the next reader.",
    )


def due_soon(loan):
    _send(
        loan.user,
        f"{loan.book.title} is due on {loan.due_on:%d %B}",
        "Please return it by then so the next reader can have it.",
    )


def overdue(loan):
    _send(
        loan.user,
        f"{loan.book.title} is overdue",
        f"It was due on {loan.due_on:%d %B}. The late fee so far is Rs {loan.fee_so_far() / 100:.2f}.",
    )
