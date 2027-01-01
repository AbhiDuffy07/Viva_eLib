"""The API for reading and listening. Opening a book needs no account. Saving your place does."""

from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import audiobooks, ebooks
from .models import Mark, Place
from .serializers import MarkSerializer, PlaceSerializer

LIBRIVOX_DOWN = "LibriVox is not answering right now. Any ebook can still be read aloud by your browser."


def _page(request):
    text = request.query_params.get("page", "1")
    return min(max(int(text), 1), 2000) if text.isdigit() else 1


class OpenToAll(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]

    def handle_exception(self, problem):
        if isinstance(problem, ebooks.NotAvailable):
            return Response({"detail": str(problem)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if isinstance(problem, audiobooks.NotAvailable):
            return Response({"detail": LIBRIVOX_DOWN}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return super().handle_exception(problem)


def _place_of(user, kind, number):
    if not user.is_authenticated:
        return None
    place = user.places.filter(kind=kind, item_id=number).first()
    return PlaceSerializer(place).data if place else None


# --- Ebooks -----------------------------------------------------------------


class Shelves(OpenToAll):
    throttle_scope = "reading"

    def get(self, request):
        return Response(ebooks.shelves())


class SearchEbooks(OpenToAll):
    throttle_scope = "ebooks"

    def get(self, request):
        asked = request.query_params
        return Response(ebooks.search(asked.get("search", ""), asked.get("topic", ""), _page(request)))


class OneEbook(OpenToAll):
    throttle_scope = "reading"

    def get(self, request, number):
        book = ebooks.open_book(number)
        chapters = [{"title": c["title"], "words": c["words"]} for c in book["chapters"]]
        place = _place_of(request.user, Place.Kind.READ, number)
        return Response({**book, "chapters": chapters, "place": place})


class Chapter(OpenToAll):
    throttle_scope = "reading"

    def get(self, request, number, part):
        chapters = ebooks.open_book(number)["chapters"]
        if part >= len(chapters):
            raise Http404
        return Response(chapters[part])


class RecordingsOf(OpenToAll):
    throttle_scope = "ebooks"

    def get(self, request, number):
        return Response(audiobooks.recordings_of(ebooks.open_book(number)))


# --- Audiobooks -------------------------------------------------------------


class SearchAudiobooks(OpenToAll):
    throttle_scope = "ebooks"

    def get(self, request):
        return Response(audiobooks.search(request.query_params.get("search", ""), _page(request)))


class OneAudiobook(OpenToAll):
    throttle_scope = "reading"

    def get(self, request, number):
        book = audiobooks.open_audiobook(number)
        if not book:
            raise Http404
        return Response({**book, "place": _place_of(request.user, Place.Kind.LISTEN, number)})


# --- A reader's own shelf ---------------------------------------------------


class MyShelf(APIView):
    def get(self, request):
        marks = request.user.marks.order_by("book_title", "part", "paragraph", "start")
        return Response(
            {
                "places": PlaceSerializer(request.user.places.all(), many=True).data,
                "marks": MarkSerializer(marks, many=True).data,
            }
        )


class SavePlace(APIView):
    def handle_exception(self, problem):
        if isinstance(problem, ebooks.NotAvailable | audiobooks.NotAvailable):
            return Response(
                {"detail": "Your place was not saved."}, status=status.HTTP_503_SERVICE_UNAVAILABLE
            )
        return super().handle_exception(problem)

    def put(self, request, kind, number):
        sent = PlaceSerializer(data=request.data)
        sent.is_valid(raise_exception=True)
        where = sent.validated_data
        place = request.user.places.filter(kind=kind, item_id=number).first()
        # The title comes from the book itself, never from the browser.
        about = {} if place else self._about(kind, number)
        place, _ = Place.objects.update_or_create(
            user=request.user, kind=kind, item_id=number, defaults={**about, **where}
        )
        return Response(PlaceSerializer(place).data)

    def delete(self, request, kind, number):
        request.user.places.filter(kind=kind, item_id=number).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _about(self, kind, number):
        book = (
            ebooks.open_book(number)
            if kind == Place.Kind.READ
            else audiobooks.open_audiobook(number)
        )
        if not book:
            raise Http404
        return {"title": book["title"][:300], "author": book["author"][:200], "cover": book["cover"]}


class MarksInBook(APIView):
    def get(self, request, number):
        return Response(MarkSerializer(request.user.marks.filter(ebook_id=number), many=True).data)

    def post(self, request, number):
        sent = MarkSerializer(data=request.data)
        sent.is_valid(raise_exception=True)
        book, mark = ebooks.open_book(number), sent.validated_data
        try:
            paragraph = book["chapters"][mark["part"]]["paragraphs"][mark["paragraph"]]
        except IndexError as problem:
            raise serializers.ValidationError("That place is not in this book.") from problem
        if mark["kind"] == Mark.Kind.HIGHLIGHT:
            # Copied from the book on the server, so a quote is always what the author wrote.
            quote = paragraph[mark.get("start", 0) : mark.get("end", 0)].strip()
        else:
            quote = paragraph[:160]
        if not quote:
            raise serializers.ValidationError("Select some words first.")
        sent.save(user=request.user, ebook_id=number, book_title=book["title"][:300], quote=quote)
        return Response(sent.data, status=status.HTTP_201_CREATED)


class OneMark(APIView):
    def patch(self, request, pk):
        mark = get_object_or_404(Mark, pk=pk, user=request.user)  # someone else's mark is a 404
        note = serializers.CharField(max_length=1000, allow_blank=True).run_validation(
            request.data.get("note", "")
        )
        mark.note = note
        mark.save(update_fields=["note"])
        return Response(MarkSerializer(mark).data)

    def delete(self, request, pk):
        get_object_or_404(Mark, pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
