"""Run once a day: emails readers whose book is due tomorrow or is already late."""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from library import emails
from library.models import Loan


class Command(BaseCommand):
    help = "Email readers about books due tomorrow and books that are overdue."

    def handle(self, *args, **options):
        today = timezone.localdate()
        active = Loan.objects.filter(returned_on__isnull=True).select_related("book", "user")
        soon = active.filter(due_on=today + timedelta(days=1))
        late = active.filter(due_on__lt=today)
        for loan in soon:
            emails.due_soon(loan)
        for loan in late:
            emails.overdue(loan)
        self.stdout.write(f"{len(soon)} due tomorrow, {len(late)} overdue")
