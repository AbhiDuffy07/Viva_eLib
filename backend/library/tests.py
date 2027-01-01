"""Tests for the library's rules and for who may do what. Run: python manage.py test"""

from datetime import timedelta
from io import StringIO
from unittest.mock import patch

import httpx
from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from .models import Book, Loan, QueueEntry, User


def make_user(name, role="member"):
    return User.objects.create_user(name, f"{name}@example.com", "reading-room-7", role=role)


def signed_in(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


class LibraryTest(APITestCase):
    def setUp(self):
        cache.clear()
        self.asha, self.ravi, self.meera = (make_user(n) for n in ("asha", "ravi", "meera"))
        self.librarian = make_user("leela", "librarian")
        self.admin = make_user("anand", "admin")
        self.book = Book.objects.create(title="Dune", author="Frank Herbert", genre="Fiction")

    def borrow(self, user, book=None):
        return signed_in(user).post(f"/api/books/{(book or self.book).pk}/borrow")

    def queue(self, user):
        return signed_in(user).post(f"/api/books/{self.book.pk}/queue")

    def give_back(self, loan_id):
        with self.captureOnCommitCallbacks(execute=True):
            return signed_in(self.librarian).post(f"/api/loans/{loan_id}/return")


class BorrowingTest(LibraryTest):
    def test_borrowing_takes_the_last_copy(self):
        reply = self.borrow(self.asha)
        self.assertEqual(reply.status_code, 201)
        loan = Loan.objects.get()
        self.assertEqual(loan.due_on - loan.borrowed_on, timedelta(days=14))
        self.assertEqual(self.client.get(f"/api/books/{self.book.pk}").data["free_copies"], 0)

    def test_second_reader_is_told_to_queue(self):
        self.borrow(self.asha)
        reply = self.borrow(self.ravi)
        self.assertEqual(reply.status_code, 409)
        self.assertIn("Join the queue", reply.data["detail"])

    def test_same_book_twice_is_refused(self):
        self.book.total_copies = 2
        self.book.save()
        self.borrow(self.asha)
        self.assertEqual(self.borrow(self.asha).status_code, 409)

    def test_three_books_is_the_limit(self):
        for n in range(4):
            book = Book.objects.create(title=f"Book {n}", author="A", genre="Fiction")
            reply = self.borrow(self.asha, book)
        self.assertEqual(reply.status_code, 409)
        self.assertEqual(Loan.objects.count(), 3)


class QueueTest(LibraryTest):
    def test_returned_copy_goes_to_the_first_in_the_queue_with_an_email(self):
        loan_id = self.borrow(self.asha).data["id"]
        self.queue(self.ravi)
        self.queue(self.meera)
        self.give_back(loan_id)

        self.assertEqual(QueueEntry.objects.get(user=self.ravi).status, "ready")
        self.assertEqual(QueueEntry.objects.get(user=self.meera).status, "waiting")
        self.assertEqual([m.to for m in mail.outbox], [["ravi@example.com"]])
        # The copy is kept for Ravi, so nobody can jump the queue.
        self.assertEqual(self.borrow(self.meera).status_code, 409)
        self.assertEqual(self.borrow(self.ravi).status_code, 201)

    def test_a_hold_that_ran_out_goes_to_the_next_person(self):
        loan_id = self.borrow(self.asha).data["id"]
        self.queue(self.ravi)
        self.queue(self.meera)
        self.give_back(loan_id)
        QueueEntry.objects.filter(user=self.ravi).update(
            hold_until=timezone.localdate() - timedelta(days=1)
        )
        self.assertEqual(self.borrow(self.meera).status_code, 201)
        self.assertEqual(QueueEntry.objects.get(user=self.ravi).status, "left")

    def test_leaving_passes_the_hold_on(self):
        loan_id = self.borrow(self.asha).data["id"]
        entry_id = self.queue(self.ravi).data["id"]
        self.queue(self.meera)
        self.give_back(loan_id)
        self.assertEqual(
            signed_in(self.ravi).delete(f"/api/queue/{entry_id}").status_code, 204
        )
        self.assertEqual(QueueEntry.objects.get(user=self.meera).status, "ready")

    def test_no_queue_while_a_copy_is_free(self):
        self.assertEqual(self.queue(self.ravi).status_code, 409)

    def test_new_copies_reach_the_queue(self):
        self.borrow(self.asha)
        self.queue(self.ravi)
        signed_in(self.librarian).patch(f"/api/books/{self.book.pk}", {"total_copies": 2})
        self.assertEqual(QueueEntry.objects.get(user=self.ravi).status, "ready")


class LateFeeTest(LibraryTest):
    def lend(self, days_late):
        today = timezone.localdate()
        return Loan.objects.create(
            book=self.book, user=self.asha,
            borrowed_on=today - timedelta(days=14 + days_late),
            due_on=today - timedelta(days=days_late),
        )

    def test_three_days_late_is_six_rupees(self):
        self.assertEqual(self.give_back(self.lend(3).pk).data["fee_paise"], 600)

    def test_on_the_due_day_is_free(self):
        self.assertEqual(self.give_back(self.lend(0).pk).data["fee_paise"], 0)

    def test_returning_twice_is_refused(self):
        loan = self.lend(1)
        self.give_back(loan.pk)
        self.assertEqual(self.give_back(loan.pk).status_code, 409)

    def test_reminders(self):
        self.lend(2)
        call_command("send_due_reminders", verbosity=0, stdout=StringIO())
        self.assertIn("Rs 4.00", mail.outbox[0].body)


class RoleTest(LibraryTest):
    def test_signing_up_always_makes_a_member(self):
        reply = self.client.post(
            "/api/auth/register",
            {"username": "new", "email": "n@example.com", "password": "reading-room-7", "role": "admin"},
        )
        self.assertEqual(reply.status_code, 201)
        self.assertEqual(User.objects.get(username="new").role, "member")

    def test_visitors_can_look_but_not_borrow(self):
        self.assertEqual(self.client.get("/api/books").status_code, 200)
        self.assertEqual(self.client.post(f"/api/books/{self.book.pk}/borrow").status_code, 401)

    def test_members_cannot_use_the_desk_or_the_dashboard(self):
        member = signed_in(self.asha)
        self.assertEqual(member.get("/api/loans").status_code, 403)
        self.assertEqual(member.get("/api/dashboard").status_code, 403)
        self.assertEqual(member.post("/api/books", {"title": "X"}).status_code, 403)

    def test_librarians_add_books_but_do_not_manage_people(self):
        desk = signed_in(self.librarian)
        new = {"title": "1984", "author": "George Orwell", "genre": "Fiction", "total_copies": 2}
        self.assertEqual(desk.post("/api/books", new).status_code, 201)
        self.assertEqual(desk.get("/api/users").status_code, 403)

    def test_admin_changes_a_role_but_not_their_own(self):
        boss = signed_in(self.admin)
        self.assertEqual(
            boss.patch(f"/api/users/{self.asha.pk}", {"role": "librarian"}).status_code, 200
        )
        self.assertEqual(
            boss.patch(f"/api/users/{self.admin.pk}", {"role": "member"}).status_code, 409
        )

    def test_cannot_touch_someone_elses_queue_entry(self):
        self.borrow(self.asha)
        entry_id = self.queue(self.ravi).data["id"]
        self.assertEqual(
            signed_in(self.meera).delete(f"/api/queue/{entry_id}").status_code, 404
        )


class ListsTest(LibraryTest):
    def test_the_book_list_is_two_queries_however_many_books(self):
        for n in range(10):
            Book.objects.create(title=f"Book {n}", author="A", genre="Fiction")
        with self.assertNumQueries(2):  # one to count the pages, one for the books
            self.client.get("/api/books")

    def test_dashboard_counts(self):
        self.borrow(self.asha)
        data = signed_in(self.admin).get("/api/dashboard").data
        self.assertEqual((data["copies"], data["on_loan"], data["overdue"]), (1, 1, 0))
        self.assertEqual(data["loans_per_day"][-1]["loans"], 1)
        self.assertEqual(len(data["loans_per_day"]), 14)

    def test_ebooks_from_gutenberg(self):
        body = {"results": [{"id": 1342, "title": "Pride and Prejudice", "authors": [{"name": "Austen, Jane"}], "formats": {}}]}
        reply = httpx.Response(200, json=body, request=httpx.Request("GET", "https://gutendex.com"))
        with patch("library.ebooks.httpx.get", return_value=reply):
            data = self.client.get("/api/ebooks?search=austen").data
        self.assertEqual(data["source"], "gutenberg")
        self.assertEqual(data["results"][0]["author"], "Jane Austen")

    def test_ebooks_still_work_when_gutenberg_is_down(self):
        with patch("library.ebooks.httpx.get", side_effect=httpx.ConnectTimeout("slow")):
            data = self.client.get("/api/ebooks?search=wells").data
        self.assertEqual(data["source"], "saved")
        self.assertEqual(len(data["results"]), 2)
