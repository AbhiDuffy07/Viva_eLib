"""The API. Each view checks who is asking, calls a rule in services.py and returns JSON."""

from datetime import timedelta

from django.db.models import Count, F, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from . import importer, services
from .models import Book, Library, Loan, QueueEntry, User
from .permissions import IsAdmin, IsLibrarian, ReadAnyoneWriteLibrarian
from .serializers import (
    BookSerializer,
    CardSerializer,
    LibrarySerializer,
    LoanSerializer,
    QueueSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _count(model, **filters):
    """A count per book, done inside the database, so a list of 24 books is still one query."""
    rows = model.objects.filter(book=OuterRef("pk"), **filters).order_by().values("book")
    return Coalesce(Subquery(rows.annotate(n=Count("pk")).values("n")), 0)


def books_with_counts():
    return Book.objects.select_related("library").annotate(
        out=_count(Loan, returned_on__isnull=True),
        held=_count(QueueEntry, status="ready"),
        waiting=_count(QueueEntry, status="waiting"),
    ).annotate(free_copies=F("total_copies") - F("out") - F("held"))


def _obey(rule, *args):
    """Run a library rule. A broken rule becomes 409 Conflict with a message for the reader."""
    try:
        return rule(*args), None
    except services.RuleBroken as no:
        return None, Response({"detail": str(no)}, status=status.HTTP_409_CONFLICT)


# --- Accounts ---------------------------------------------------------------


class Login(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class Register(generics.CreateAPIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"
    serializer_class = RegisterSerializer


@api_view(["GET"])
def me(request):
    return Response(UserSerializer(request.user).data)


def people_of(library):
    """Everyone with a card for this library or a job in it."""
    return (
        User.objects.filter(Q(cards__library=library) | Q(library=library))
        .select_related("library")
        .distinct()
    )


class Users(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = UserSerializer

    def get_queryset(self):
        return people_of(self.request.user.library).order_by("username")


@api_view(["PATCH"])
@permission_classes([IsAdmin])
def change_role(request, pk):
    get_object_or_404(people_of(request.user.library), pk=pk)
    sent = UserSerializer(data={"role": request.data.get("role")}, partial=True)
    sent.is_valid(raise_exception=True)
    person, no = _obey(services.change_role, request.user, pk, sent.validated_data["role"])
    return no or Response(UserSerializer(person).data)


# --- Libraries --------------------------------------------------------------


class Libraries(generics.ListCreateAPIView):
    serializer_class = LibrarySerializer

    def get_permissions(self):
        return [AllowAny()] if self.request.method == "GET" else super().get_permissions()

    def get_queryset(self):
        libraries = Library.objects.annotate(
            titles=Count("books"), copies=Coalesce(Sum("books__total_copies"), 0)
        ).order_by("name")
        if text := self.request.query_params.get("search", "").strip():
            libraries = libraries.filter(Q(name__icontains=text) | Q(city__icontains=text))
        return libraries

    def create(self, request, *args, **kwargs):
        sent = self.get_serializer(data=request.data)
        sent.is_valid(raise_exception=True)
        library, no = _obey(lambda: services.open_library(request.user, **sent.validated_data))
        return no or Response(LibrarySerializer(library).data, status=status.HTTP_201_CREATED)


class OneLibrary(generics.RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = LibrarySerializer
    queryset = Library.objects.annotate(
        titles=Count("books"), copies=Coalesce(Sum("books__total_copies"), 0)
    )


@api_view(["POST"])
def join_library(request, pk):
    card = services.join_library(request.user, get_object_or_404(Library, pk=pk))
    return Response(CardSerializer(card).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
def my_cards(request):
    return Response(CardSerializer(request.user.cards.select_related("library"), many=True).data)


@api_view(["POST"])
@permission_classes([IsLibrarian])
def import_books(request):
    text = request.data.get("csv")
    if not isinstance(text, str) or not text.strip():
        return Response({"detail": "Choose a CSV file."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        return Response(importer.import_books(request.user.library, text))
    except importer.BadFile as problem:
        return Response({"detail": str(problem)}, status=status.HTTP_400_BAD_REQUEST)


# --- Books ------------------------------------------------------------------


class Books(generics.ListCreateAPIView):
    permission_classes = [ReadAnyoneWriteLibrarian]
    serializer_class = BookSerializer

    def get_queryset(self):
        books = books_with_counts().order_by("title", "id")
        library = self.request.query_params.get("library", "")
        if library.isdigit():
            books = books.filter(library=library)
        if text := self.request.query_params.get("search", "").strip():
            books = books.filter(Q(title__icontains=text) | Q(author__icontains=text))
        if genre := self.request.query_params.get("genre"):
            books = books.filter(genre=genre)
        return books

    def perform_create(self, serializer):
        serializer.save(library=self.request.user.library)


class OneBook(generics.RetrieveUpdateAPIView):
    permission_classes = [ReadAnyoneWriteLibrarian]
    serializer_class = BookSerializer
    http_method_names = ["get", "patch"]

    def get_queryset(self):
        books = books_with_counts()
        if self.request.method == "PATCH":
            books = books.filter(library=self.request.user.library_id)
        return books

    def retrieve(self, request, *args, **kwargs):
        book = self.get_object()
        elsewhere = (
            books_with_counts()
            .filter(title__iexact=book.title, author__iexact=book.author, free_copies__gt=0)
            .exclude(library=book.library_id)
        )
        also_at = [{"id": b.id, "library_name": b.library.name, "city": b.library.city} for b in elsewhere[:5]]
        has_card = (
            request.user.is_authenticated
            and request.user.cards.filter(library=book.library_id).exists()
        )
        return Response({**self.get_serializer(book).data, "also_at": also_at, "has_card": has_card})

    def perform_update(self, serializer):
        book = serializer.save()
        services.copies_changed(book.pk)


@api_view(["GET"])
@permission_classes([AllowAny])
def genres(request):
    books = Book.objects.order_by("genre")
    library = request.query_params.get("library", "")
    if library.isdigit():
        books = books.filter(library=library)
    return Response(books.values_list("genre", flat=True).distinct())


@api_view(["POST"])
def borrow(request, pk):
    get_object_or_404(Book, pk=pk)
    loan, no = _obey(services.borrow, request.user, pk)
    return no or Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def join_queue(request, pk):
    get_object_or_404(Book, pk=pk)
    entry, no = _obey(services.join_queue, request.user, pk)
    return no or Response(QueueSerializer(entry).data, status=status.HTTP_201_CREATED)


# --- A reader's own books ---------------------------------------------------


@api_view(["GET"])
def my_books(request):
    queue = request.user.queue.filter(status__in=["waiting", "ready"]).select_related("book__library")
    return Response(
        {
            "loans": LoanSerializer(
                request.user.loans.select_related("book__library", "user"), many=True
            ).data,
            "queue": QueueSerializer(queue, many=True).data,
        }
    )


@api_view(["DELETE"])
def leave_queue(request, pk):
    get_object_or_404(QueueEntry, pk=pk, user=request.user)  # someone else's entry is a 404
    services.leave_queue(request.user, pk)
    return Response(status=status.HTTP_204_NO_CONTENT)


# --- The librarian's desk ---------------------------------------------------


class ActiveLoans(generics.ListAPIView):
    """Books that are out. Posting a card number and a book lends it over the counter."""

    permission_classes = [IsLibrarian]
    serializer_class = LoanSerializer

    def get_queryset(self):
        return (
            Loan.objects.filter(returned_on__isnull=True, book__library=self.request.user.library)
            .select_related("book__library", "user")
            .order_by("due_on")
        )

    def post(self, request):
        library = request.user.library
        book = get_object_or_404(library.books, pk=request.data.get("book"))
        card, no = _obey(services.find_card, library, str(request.data.get("card", "")))
        if no:
            return no
        loan, no = _obey(services.borrow, card.user, book.pk)
        return no or Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsLibrarian])
def return_loan(request, pk):
    get_object_or_404(Loan, pk=pk, book__library=request.user.library)
    loan, no = _obey(services.return_loan, pk)
    return no or Response(LoanSerializer(loan).data)


# --- Admin dashboard --------------------------------------------------------

DASHBOARD_DAYS = 14


@api_view(["GET"])
@permission_classes([IsAdmin])
def dashboard(request):
    library = request.user.library
    today = timezone.localdate()
    loans = Loan.objects.filter(book__library=library)
    first_day = today - timedelta(days=DASHBOARD_DAYS - 1)
    active = loans.filter(returned_on__isnull=True)
    per_day = dict(
        loans.filter(borrowed_on__gte=first_day)
        .order_by()
        .values_list("borrowed_on")
        .annotate(n=Count("id"))
    )
    days = [first_day + timedelta(days=i) for i in range(DASHBOARD_DAYS)]
    return Response(
        {
            "library": library.name,
            "members": library.members.count(),
            "copies": library.books.aggregate(n=Sum("total_copies"))["n"] or 0,
            "on_loan": active.count(),
            "overdue": active.filter(due_on__lt=today).count(),
            "waiting": QueueEntry.objects.filter(
                book__library=library, status="waiting"
            ).count(),
            "fees_paise": loans.aggregate(n=Sum("fee_paise"))["n"] or 0,
            "loans_per_day": [{"day": d, "loans": per_day.get(d, 0)} for d in days],
            "most_borrowed": list(
                library.books.annotate(times=Count("loans"))
                .filter(times__gt=0)
                .order_by("-times", "title")
                .values("id", "title", "times")[:6]
            ),
        }
    )
