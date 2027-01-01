"""Tests for the library's rules and for who may do what. Run: python manage.py test"""

from datetime import timedelta
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
from django.core import mail
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from . import booktext, ebooks
from .models import Book, Library, Loan, Mark, Membership, Place, QueueEntry, User


def make_user(name, role="member", works_at=None, cards=()):
    user = User.objects.create_user(
        name, f"{name}@example.com", "reading-room-7", role=role, library=works_at
    )
    for library in cards:
        Membership.objects.create(user=user, library=library)
    return user


def signed_in(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


class LibraryTest(APITestCase):
    def setUp(self):
        cache.clear()
        self.home = Library.objects.create(name="Riverside College Library", city="Bengaluru")
        self.other = Library.objects.create(name="Lakeview Public Library", city="Mysuru")
        self.asha, self.ravi, self.meera = (
            make_user(n, cards=[self.home]) for n in ("asha", "ravi", "meera")
        )
        self.librarian = make_user("leela", "librarian", self.home)
        self.admin = make_user("anand", "admin", self.home)
        self.stranger = make_user("nila", "admin", self.other)
        self.book = self.add_book("Dune", "Frank Herbert")

    def add_book(self, title, author="A", library=None, **more):
        return Book.objects.create(
            library=library or self.home, title=title, author=author, genre="Fiction", **more
        )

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
            book = self.add_book(f"Book {n}")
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
            self.add_book(f"Book {n}")
        with self.assertNumQueries(2):  # one to count the pages, one for the books
            self.client.get("/api/books")

    def test_dashboard_counts(self):
        self.borrow(self.asha)
        data = signed_in(self.admin).get("/api/dashboard").data
        self.assertEqual((data["copies"], data["on_loan"], data["overdue"]), (1, 1, 0))
        self.assertEqual(data["loans_per_day"][-1]["loans"], 1)
        self.assertEqual(len(data["loans_per_day"]), 14)


class ManyLibrariesTest(LibraryTest):
    """One app, many libraries. Nobody may reach into a library they do not work at."""

    def test_joining_gives_a_card_and_joining_twice_gives_the_same_one(self):
        first = signed_in(self.asha).post(f"/api/libraries/{self.other.pk}/join").data
        again = signed_in(self.asha).post(f"/api/libraries/{self.other.pk}/join").data
        self.assertEqual(first["number"], again["number"])
        self.assertTrue(first["number"].startswith("LPL-"))

    def test_no_borrowing_without_a_card(self):
        book = self.add_book("Emma", library=self.other)
        reply = self.borrow(self.asha, book)
        self.assertEqual(reply.status_code, 409)
        self.assertIn("Join Lakeview Public Library first", reply.data["detail"])

    def test_the_limit_is_per_library(self):
        for n in range(3):
            self.borrow(self.asha, self.add_book(f"Book {n}"))
        Membership.objects.create(user=self.asha, library=self.other)
        reply = self.borrow(self.asha, self.add_book("Emma", library=self.other))
        self.assertEqual(reply.status_code, 201)

    def test_lending_over_the_counter_by_card_number(self):
        card = self.asha.cards.get().number
        desk = signed_in(self.librarian)
        loan = desk.post("/api/loans", {"card": card.lower(), "book": self.book.pk})
        self.assertEqual(loan.status_code, 201)
        self.assertEqual(Loan.objects.get().user, self.asha)
        for wrong in ("RCL-99999", "LPL-" + card[4:], "hello", ""):
            reply = desk.post("/api/loans", {"card": wrong, "book": self.book.pk})
            self.assertEqual(reply.status_code, 409)
        sneaky = signed_in(self.asha).post("/api/loans", {"card": card, "book": self.book.pk})
        self.assertEqual(sneaky.status_code, 403)

    def test_staff_cannot_touch_another_librarys_books_loans_or_numbers(self):
        loan = self.borrow(self.asha).data["id"]
        nila = signed_in(self.stranger)
        self.assertEqual(nila.post(f"/api/loans/{loan}/return").status_code, 404)
        self.assertEqual(
            nila.patch(f"/api/books/{self.book.pk}", {"total_copies": 9}).status_code, 404
        )
        self.assertEqual(nila.get("/api/loans").data["count"], 0)
        self.assertEqual(nila.get("/api/dashboard").data["on_loan"], 0)
        self.assertEqual(nila.get("/api/users").data["count"], 1)  # only herself
        self.assertEqual(
            nila.patch(f"/api/users/{self.asha.pk}", {"role": "librarian"}).status_code, 404
        )

    def test_a_new_book_goes_to_the_librarians_own_library(self):
        sent = {"title": "Emma", "author": "Jane Austen", "genre": "Fiction", "total_copies": 1,
                "library": self.other.pk}
        book = signed_in(self.librarian).post("/api/books", sent).data
        self.assertEqual(book["library"], self.home.pk)

    def test_adding_a_library_makes_you_its_admin_only(self):
        reply = signed_in(self.asha).post("/api/libraries", {"name": "Hill Library", "city": "Ooty"})
        self.assertEqual(reply.status_code, 201)
        self.asha.refresh_from_db()
        self.assertEqual((self.asha.role, self.asha.library_id), ("admin", reply.data["id"]))
        again = signed_in(self.asha).post("/api/libraries", {"name": "Second", "city": "Ooty"})
        self.assertEqual(again.status_code, 409)

    def test_a_book_page_says_where_else_it_is_free(self):
        self.borrow(self.asha)
        self.add_book("Dune", "Frank Herbert", library=self.other)
        data = self.client.get(f"/api/books/{self.book.pk}").data
        self.assertEqual([b["library_name"] for b in data["also_at"]], ["Lakeview Public Library"])


class ImportTest(LibraryTest):
    def load(self, text, user=None):
        return signed_in(user or self.librarian).post("/api/books/import", {"csv": text})

    def test_loads_new_books_and_reports_bad_rows(self):
        reply = self.load(
            "\ufeffBook Name,Author,Category,Qty\nEmma,Jane Austen,Classics,2\n,Nobody,X,1\nKim,Rudyard Kipling,Classics,many\n"
        )
        self.assertEqual(reply.data["added"], 1)
        self.assertEqual([p["row"] for p in reply.data["problems"]], [3, 4])
        book = Book.objects.get(title="Emma")
        self.assertEqual((book.library, book.total_copies), (self.home, 2))

    def test_loading_again_updates_copies_and_serves_the_queue(self):
        self.borrow(self.asha)
        self.queue(self.ravi)
        with self.captureOnCommitCallbacks(execute=True):
            reply = self.load("title,author,copies\nDUNE,frank  herbert,2\n")
        self.assertEqual((reply.data["added"], reply.data["updated"]), (0, 1))
        self.assertEqual(len(mail.outbox), 1)  # the new copy went to Ravi

    def test_an_isbn_brings_the_cover_and_a_broken_one_is_left_out(self):
        self.load("title,author,isbn\nA,X,978-0-14-143951-8\nB,X,9.78014E+12\nC,X,0-8044-2957-X\n")
        found = dict(Book.objects.filter(author="X").values_list("title", "isbn"))
        self.assertEqual(found, {"A": "9780141439518", "B": "", "C": "080442957X"})
        sent = {"title": "D", "author": "X", "genre": "F", "total_copies": 1, "isbn": "9780141439519"}
        reply = signed_in(self.librarian).post("/api/books", sent)
        self.assertEqual(reply.status_code, 400)

    def test_needs_the_right_columns_and_the_right_person(self):
        self.assertEqual(self.load("a,b\n1,2\n").status_code, 400)
        self.assertEqual(self.load("title,author\nX,Y\n", self.asha).status_code, 403)


class ChaptersTest(SimpleTestCase):
    def test_every_stored_book_opens_with_chapters(self):
        """All the built-in books, so a broken file can never reach a reader."""
        self.assertGreaterEqual(len(ebooks.built_in()), 100)
        for number in ebooks.built_in():
            about, text = ebooks._load(number)
            chapters = booktext.parse(text)
            kept = sum(c["words"] for c in chapters) / len(text.split())
            with self.subTest(about["title"]):
                self.assertGreater(kept, 0.88)
                self.assertLess(max(c["words"] for c in chapters), 20_500)
                self.assertNotIn("gutenberg", " ".join(c["title"] for c in chapters).lower())

    def test_contents_page_verse_and_shouting(self):
        text = (
            "*** START OF THIS EBOOK ***\nA Book\n\nCHAPTER I. THE FIRST\n\nCHAPTER II. THE SECOND\n\n"
            + "CHAPTER I. THE FIRST\n\n" + "word " * 400 + "\n\nRoses are red\nViolets are blue\n\n"
            + "CHAPTER II. THE SECOND\n\n" + "word " * 400 + "\n\nIII\n\n" + "word " * 400
            + "\n*** END OF THIS EBOOK ***\nlicence"
        )
        chapters = booktext.parse(text)
        self.assertEqual(
            [c["title"] for c in chapters], ["Chapter I. The First", "Chapter II. The Second", "Chapter III"]
        )
        self.assertEqual(chapters[0]["paragraphs"][-1], "Roses are red\nViolets are blue")
        self.assertNotIn("licence", str(chapters))


def answer(body, status=200):
    if isinstance(body, str):
        return httpx.Response(status, text=body, request=httpx.Request("GET", "https://example.com"))
    return httpx.Response(status, json=body, request=httpx.Request("GET", "https://example.com"))


MEMORY = "django.core.cache.backends.locmem.LocMemCache"
in_memory = override_settings(
    CACHES={"default": {"BACKEND": MEMORY}, "texts": {"BACKEND": MEMORY, "LOCATION": "texts"}}
)


@in_memory
class ReadingTest(LibraryTest):
    ALICE = 11

    def test_search_covers_all_of_project_gutenberg_without_the_internet(self):
        with patch("library.ebooks.httpx.get", side_effect=httpx.ConnectError("offline")):
            bronte = self.client.get("/api/ebooks?search=emily bronte").data
            all_books = self.client.get("/api/ebooks").data
        self.assertEqual(bronte["results"][0]["title"], "Wuthering Heights")  # typed without the dots
        self.assertGreater(all_books["count"], 60_000)
        self.assertTrue(all_books["more"])
        self.assertEqual(self.client.get("/api/ebooks?search=zzzzqq").data["count"], 0)

    def test_a_kind_starts_with_its_own_stored_shelf(self):
        data = self.client.get("/api/ebooks?topic=Detective stories").data
        self.assertEqual(data["results"][0]["shelf"], "Detective stories")
        shelf = ebooks.shelves()[1]["books"]
        self.assertEqual({b["id"] for b in data["results"][: len(shelf)]}, {b["id"] for b in shelf})

    def test_a_visitor_can_read_a_stored_book_with_no_internet(self):
        with patch("library.ebooks.httpx.get", side_effect=httpx.ConnectError("offline")):
            book = self.client.get(f"/api/ebooks/{self.ALICE}").data
            chapter = self.client.get(f"/api/ebooks/{self.ALICE}/chapters/0").data
        self.assertEqual(book["title"], "Alice’s Adventures in Wonderland")
        self.assertIn("White Rabbit", " ".join(chapter["paragraphs"]))
        self.assertEqual(self.client.get(f"/api/ebooks/{self.ALICE}/chapters/99").status_code, 404)

    def test_other_books_are_downloaded_once(self):
        text = "Title: A Small Book\nAuthor: Some One\n\n*** START OF X ***\n" + "word " * 50 + "\n*** END OF X"
        with patch("library.ebooks.httpx.get", return_value=answer(text)) as get:
            first = self.client.get("/api/ebooks/14").data
            self.client.get("/api/ebooks/14")
        self.assertIn("CIA World Factbook", first["title"])
        self.assertEqual(get.call_count, 1)

    def test_a_book_that_cannot_load_says_so(self):
        with patch("library.ebooks.httpx.get", side_effect=httpx.ConnectError("offline")):
            reply = self.client.get("/api/ebooks/14")
        self.assertEqual(reply.status_code, 503)
        self.assertIn("internet", reply.data["detail"])

    def test_a_number_that_is_no_book_says_so(self):
        self.assertIn("no book", self.client.get("/api/ebooks/999999999").data["detail"])

    def test_your_place_is_saved_for_you_alone(self):
        url = f"/api/places/read/{self.ALICE}"
        where = {"part": 2, "position": 7, "percent": 20}
        self.assertEqual(self.client.put(url, where).status_code, 401)
        signed_in(self.asha).put(url, where)
        signed_in(self.asha).put(url, {**where, "part": 3})
        self.assertEqual(Place.objects.count(), 1)
        self.assertEqual(signed_in(self.asha).get(f"/api/ebooks/{self.ALICE}").data["place"]["part"], 3)
        self.assertIsNone(signed_in(self.ravi).get(f"/api/ebooks/{self.ALICE}").data["place"])

    def test_a_highlight_is_copied_from_the_book_itself(self):
        asha = signed_in(self.asha)
        url = f"/api/ebooks/{self.ALICE}/marks"
        mark = {"kind": "highlight", "part": 0, "paragraph": 0, "start": 0, "end": 5, "quote": "fake"}
        made = asha.post(url, mark).data
        self.assertEqual(made["quote"], ebooks.open_book(self.ALICE)["chapters"][0]["paragraphs"][0][:5].strip())
        self.assertEqual(asha.post(url, {**mark, "paragraph": 99999}).status_code, 400)
        self.assertEqual(asha.post(url, {**mark, "end": 0}).status_code, 400)
        self.assertEqual(signed_in(self.ravi).delete(f"/api/marks/{made['id']}").status_code, 404)
        asha.patch(f"/api/marks/{made['id']}", {"note": "Opening line"})
        self.assertEqual(Mark.objects.get().note, "Opening line")


@in_memory
class AudiobookTest(LibraryTest):
    # The shape of a real LibriVox answer, shortened.
    BOOK = {
        "id": "200", "title": "Alice's Adventures in Wonderland", "language": "English",
        "url_text_source": "https://www.gutenberg.org/etext/11", "num_sections": "2",
        "totaltimesecs": 1375, "authors": [{"first_name": "Lewis", "last_name": "Carroll"}],
        "coverart_jpg": "http://archive.org/download/a/a.jpg",
        "sections": [
            {"title": "Chapter 1", "playtime": "640", "readers": [{"display_name": "K. M."}],
             "listen_url": "https://www.archive.org/download/a/1.mp3"},
            {"title": "Elsewhere", "playtime": "1", "listen_url": "https://evil.example/x.mp3"},
        ],
    }

    def test_one_audiobook_plays_only_from_trusted_sites(self):
        with patch("library.audiobooks.httpx.get", return_value=answer({"books": [self.BOOK]})):
            book = self.client.get("/api/audiobooks/200").data
        self.assertEqual([s["title"] for s in book["sections"]], ["Chapter 1"])
        self.assertEqual(book["sections"][0]["seconds"], 640)
        self.assertEqual(book["cover"], "https://archive.org/download/a/a.jpg")

    def test_an_ebook_finds_its_own_recording(self):
        wrong = {**self.BOOK, "id": "9", "url_text_source": "https://www.gutenberg.org/etext/111"}
        with patch("library.audiobooks.httpx.get", return_value=answer({"books": [wrong, self.BOOK]})):
            found = self.client.get("/api/ebooks/11/recordings").data
        self.assertEqual([b["id"] for b in found], [200])

    def test_your_place_in_an_audiobook_is_saved(self):
        where = {"part": 1, "position": 95.5, "percent": 40}
        with patch("library.audiobooks.httpx.get", return_value=answer({"books": [self.BOOK]})):
            signed_in(self.asha).put("/api/places/listen/200", where)
            place = signed_in(self.asha).get("/api/audiobooks/200").data["place"]
        self.assertEqual((place["part"], place["position"], place["percent"]), (1, 95.5, 40))
        shelf = signed_in(self.asha).get("/api/my-shelf").data["places"]
        self.assertEqual(shelf[0]["title"], "Alice's Adventures in Wonderland")

    def test_nothing_found_is_empty_and_down_is_said_plainly(self):
        with patch("library.audiobooks.httpx.get", return_value=answer({"error": "none"}, 404)):
            self.assertEqual(self.client.get("/api/audiobooks?search=zzz").data["results"], [])
        with patch("library.audiobooks.httpx.get", side_effect=httpx.ConnectTimeout("slow")):
            reply = self.client.get("/api/audiobooks?search=emma")
        self.assertEqual(reply.status_code, 503)
        self.assertIn("read aloud", reply.data["detail"])


class OnlineTest(APITestCase):
    def test_every_screen_gets_the_website_but_a_wrong_api_address_does_not(self):
        with TemporaryDirectory() as folder:
            (Path(folder) / "index.html").write_text("<title>Viva eLib</title>")
            with self.settings(WEBSITE=Path(folder)):
                page = self.client.get("/ebooks/11/read")
                self.assertIn(b"Viva eLib", b"".join(page.streaming_content))
                self.assertEqual(self.client.get("/api/nothing-here").status_code, 404)

    def test_sample_accounts_need_their_own_password_online(self):
        with self.settings(DEBUG=False), patch.dict("os.environ", {"DEMO_PASSWORD": ""}):
            with self.assertRaises(CommandError):
                call_command("seed_demo", stdout=StringIO())
